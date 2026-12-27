// A project on a session's worker: while the session holds one, its agents get the prompt of their role (the main
// conversation orchestrates, every other one is a thread) and the tool that sets a thread's note, and the orchestrator is
// refused calls that wait for a thread: they would hold the person's messages back.

import {
	agentTool,
	arr,
	contribute,
	defineFacet,
	forbidden,
	isFullPath,
	obj,
	str,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { chord, hook, ToolTask } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { FILES_AT_ONCE, NOTE_MAX, type Pin, type ProjectFile, type ProjectId, ProjectKind } from "./contract.ts";
import { samePin } from "./items.ts";
import { projectsPlugin } from "./plugin.ts";
import { NO_WAITING, projectPrompt, type ToolNames, waitsForThread } from "./prompt.ts";

const NOTE = agentTool(ProjectKind.name, "note");
const ADD_FILES = agentTool(ProjectKind.name, "add-files");

const NAMES: ToolNames = {
	spawn: agentTool(SubagentToolsKind.name, "spawn"),
	send: agentTool(SubagentToolsKind.name, "send"),
	stop: agentTool(SubagentToolsKind.name, "stop"),
	ask: agentTool(Workspace.name, "ask"),
	note: NOTE,
	addFiles: ADD_FILES,
};

export default defineFacet((host) => {
	contribute(host, projectsPlugin.id("project-part"), (self) => {
		const settings = self.registry(SessionSettings);
		/** Whether a conversation is the orchestrator's; `undefined` while the session's settings aren't known. */
		const orchestrates = (conversation: Parameters<typeof conversationKey>[0]) => {
			const now = settings.value;
			return now?.known === true ? conversationKey(conversation) === now.main : undefined;
		};
		/** Where a conversation works: its own choice, else the main one's, else the session's. */
		const locationOf = (conversation: Parameters<typeof conversationKey>[0]) => {
			const now = settings.value;
			if (now?.known !== true) return null;
			const own = now.conversations.get(conversationKey(conversation))?.location;
			if (own !== undefined) return own;
			const main = now.conversations.get(now.main)?.location;
			return main === undefined ? now.location : main;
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
				description:
					"This session's project: the line each thread shows in the person's list, and the project's files.",
				hooks: [neverWait],
				tools: [noteTool(project.thing), addFilesTool(project.thing, locationOf)],
				prompt: [
					{
						key: "project",
						render: ({ conversationId }) => {
							const main = orchestrates(conversationId);
							if (main === undefined) return undefined;
							return projectPrompt(
								main ? "orchestrator" : "thread",
								{
									instructions: read?.goal.value ?? "",
									pins: (read?.pins.value ?? []).map(pinWords),
									files: unpinned(read?.files.value ?? [], read?.pins.value ?? []).map(({ path }) => path),
								},
								NAMES,
							);
						},
					},
				],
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

/** A pin as the prompt says it: a path, or a thing by its name and id. */
function pinWords(pin: Pin): string {
	return pin.kind === "file" ? pin.file.path : `"${pin.name}" (thing ${pin.thing} in this session)`;
}

/** The files not pinned too: each is said once. */
function unpinned(files: readonly ProjectFile[], pins: readonly Pin[]): readonly ProjectFile[] {
	return files.filter((file) => !pins.some((pin) => samePin(pin, { kind: "file", file })));
}

/** Adds files on the machine the calling conversation works on to the project. */
function addFilesTool(
	project: ProjectId,
	locationOf: (
		conversation: Parameters<typeof conversationKey>[0],
	) => { readonly machine: ProjectFile["machine"] } | null,
) {
	return defineTool({
		name: ADD_FILES,
		description:
			"Adds files or folders to the project, where the person sees and opens them (Threads, Context). `paths` are " +
			"full paths on the machine you work on. The files stay where they are, so keep them: a deleted one shows as missing.",
		parameters: obj({ paths: arr(str({ min: 1 }), { min: 1, max: FILES_AT_ONCE }) }),
		structuredOutputSchema: obj({}),
		execute: async ({ paths }, api, context) => {
			const machine = locationOf(api.conversationId)?.machine;
			if (machine === undefined) throw forbidden("projects: you work on no machine, so there is no file to add");
			const partial = paths.find((path) => !isFullPath(path));
			if (partial !== undefined) throw forbidden(`projects: "${partial}" is not a full path`);
			const files = paths.map((path) => ({ machine, path }));
			await chord(
				async (ctx) => (await getThingWith(ProjectKind, project, "write", ctx)).addFiles({ files }, ctx),
				context,
			);
			return answered({});
		},
	});
}
