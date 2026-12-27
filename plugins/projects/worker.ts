// A project on a session's worker: while the session holds one, its agents get the prompt of their role (the main
// conversation orchestrates, every other one is a thread) and the tool that sets a thread's note, and the orchestrator is
// refused calls that wait for a thread: they would hold the person's messages back.

import { agentTool, contribute, defineFacet, obj, str, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { chord, hook, ToolTask } from "@earendil-works/pi-roam/v1/worker";
import {
	againWhen,
	answered,
	defineTool,
	getThingWith,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { NOTE_MAX, type ProjectId, ProjectKind } from "./contract.ts";
import { projectsPlugin } from "./plugin.ts";
import { NO_WAITING, projectPrompt, type ToolNames, waitsForThread } from "./prompt.ts";

const NOTE = agentTool(ProjectKind.name, "note");

const NAMES: ToolNames = {
	spawn: agentTool(SubagentToolsKind.name, "spawn"),
	send: agentTool(SubagentToolsKind.name, "send"),
	stop: agentTool(SubagentToolsKind.name, "stop"),
	ask: agentTool(Workspace.name, "ask"),
	note: NOTE,
};

export default defineFacet((host) => {
	contribute(host, projectsPlugin.id("project-part"), (self) => {
		const settings = self.registry(SessionSettings);
		/** Whether a conversation is the orchestrator's; `undefined` while the session's settings aren't known. */
		const orchestrates = (conversation: Parameters<typeof conversationKey>[0]) => {
			const now = settings.value;
			return now?.known === true ? conversationKey(conversation) === now.main : undefined;
		};
		// One hook for the plugin's life: it applies only while the session holds a project.
		const neverWait = hook(ToolTask, {
			beforeTool: async (call, api) =>
				waitsForThread(call.name, call.arguments, NAMES) && orchestrates(api.conversationId) === true
					? { block: NO_WAITING }
					: undefined,
		});
		thingHarness(self, ProjectKind, (things) => {
			const project = things.at(-1);
			if (project === undefined) return {};
			const read = withTicks(project.ref, "read");
			return {
				description: "This session's project: the line each thread shows in the person's list.",
				hooks: [neverWait],
				tools: [noteTool(project.thing)],
				prompt: [
					{
						key: "project",
						render: ({ conversationId }) => {
							const main = orchestrates(conversationId);
							if (main === undefined) return undefined;
							return projectPrompt(main ? "orchestrator" : "thread", read?.goal.value ?? "", NAMES);
						},
					},
				],
				...(read === undefined ? {} : { again: againWhen([read.goal], (goal) => goal) }),
			};
		});
	});
});

/** Sets the calling conversation's line in the project's list. */
function noteTool(project: ProjectId) {
	return defineTool({
		name: NOTE,
		description: `Sets the line your thread shows in the person's list of threads: one plain sentence, at most ${NOTE_MAX} characters. It replaces the line before.`,
		parameters: obj({ line: str({ min: 1, max: NOTE_MAX }) }),
		structuredOutputSchema: obj({}),
		execute: async ({ line }, api, context) => {
			const conversation = conversationKey(api.conversationId);
			await chord(
				async (ctx) =>
					(await getThingWith(ProjectKind, project, "write", ctx)).setNote({ conversation, line }, ctx),
				context,
			);
			return answered({});
		},
	});
}
