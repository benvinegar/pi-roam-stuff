// A project on a session's worker: while the session holds one, its agents get the prompt of their role (the main
// conversation orchestrates, every other one is a thread) and the tool that sets a thread's note, and the orchestrator is
// refused calls that wait for a thread: they would hold the person's messages back.

import {
	agentTool,
	arr,
	bool,
	type Context,
	contribute,
	defineFacet,
	forbidden,
	int,
	invalid,
	isFullPath,
	Locate,
	NOT_ASKED,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	ThingId,
	union,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineRow, Machines } from "@earendil-works/pi-roam/v1/environments";
import { FilePath } from "@earendil-works/pi-roam/v1/files";
import { conversationId, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { chord, hook, ToolTask } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	FILES_AT_ONCE,
	NOTE_MAX,
	type Pin,
	type Place,
	type ProjectFile,
	type ProjectId,
	ProjectKind,
	PullUrl,
	STEPS_MAX,
	Steps,
} from "./contract.ts";
import { projectsPlugin } from "./plugin.ts";
import { locationWords, machineNamed, notHere, notOwn, placeLine } from "./src/agents/places.ts";
import { NO_WAITING, projectPrompt, type ToolNames, waitsForThread } from "./src/agents/prompt.ts";
import { BRANCH_PATTERN, makeWorktree, REPO_PATTERN, removeWorktree } from "./src/agents/worktrees.ts";
import { pullsIn } from "./src/pull-requests/pulls-in.ts";
import { samePin } from "./src/shared/items.ts";
import { firstProject } from "./src/shared/one-project.ts";

const NOTE = agentTool(ProjectKind.name, "note");
const ADD_FILES = agentTool(ProjectKind.name, "add-files");
const SHOW_ARTIFACT = agentTool(ProjectKind.name, "show-artifact");
const REMEMBER = agentTool(ProjectKind.name, "remember");
const EDIT_MEMORY = agentTool(ProjectKind.name, "edit-memory");
const MAKE_WORKTREE = agentTool(ProjectKind.name, "make-worktree");
const REMOVE_WORKTREE = agentTool(ProjectKind.name, "remove-worktree");

const NAMES: ToolNames = {
	spawn: agentTool(SubagentToolsKind.name, "spawn"),
	send: agentTool(SubagentToolsKind.name, "send"),
	stop: agentTool(SubagentToolsKind.name, "stop"),
	ask: agentTool(Workspace.name, "ask"),
	note: NOTE,
	addFiles: ADD_FILES,
	showArtifact: SHOW_ARTIFACT,
	remember: REMEMBER,
	editMemory: EDIT_MEMORY,
	makeWorktree: MAKE_WORKTREE,
	removeWorktree: REMOVE_WORKTREE,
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
		/** How many threads that aren't resolved work on each machine. */
		const threadsOn = (machine: string) => {
			const now = settings.value;
			if (now?.known !== true) return 0;
			return [...now.conversations].filter(
				([key, { name, archived, location }]) =>
					name !== undefined &&
					archived !== true &&
					(location ?? locationOf(conversationId(key)))?.machine === machine,
			).length;
		};
		/** Threads start only on the machines ticked: the person's, or, before they changed any, the project's own. */
		const onlyPlaces = hook(ToolTask, {
			beforeTool: async (call, api, context) => {
				if (call.name !== NAMES.spawn || orchestrates(api.conversationId) !== true) return undefined;
				const asked = (call.arguments as { readonly location?: { readonly machine?: string } }).location?.machine;
				const places = placesNow();
				if (places.length === 0) {
					// Nobody changed the ticks yet: the project's own machine alone has one. Without a location the thread
					// works where the project does.
					if (asked === undefined) return undefined;
					const why = notOwn(asked, locationOf(api.conversationId)?.machine, await machinesNow(context));
					return why === undefined ? undefined : { block: why };
				}
				let machine = asked ?? locationOf(api.conversationId)?.machine;
				// Anything but a ticked machine's id may be a name, which only the session's own list of machines settles.
				if (asked !== undefined && !places.some((place) => place.machine === asked))
					machine = machineNamed(asked, await machinesNow(context));
				const why = notHere(machine, places);
				return why === undefined ? undefined : { block: why };
			},
		});
		// One hook for the plugin's life: it applies only while the session holds a project.
		const neverWait = hook(ToolTask, {
			beforeTool: async (call, api) =>
				waitsForThread(call.name, call.arguments, NAMES) && orchestrates(api.conversationId) === true
					? { block: NO_WAITING }
					: undefined,
		});
		// The project held last: the hook below is made once, as `neverWait`.
		let held: ProjectId | undefined;
		/** A pull request a thread opens with the GitHub CLI is its output, whether or not it says so. */
		const pullsOpened = hook(ToolTask, {
			afterTool: async (call, result, api, context) => {
				const pulls = pullsIn(call.name, call.arguments, result);
				const project = held;
				if (pulls.length > 0 && project !== undefined && orchestrates(api.conversationId) === false) {
					const conversation = conversationKey(api.conversationId);
					await chord(
						async (ctx) =>
							(await getThingWith(ProjectKind, project, "write", ctx)).addPulls(
								{ conversation, pulls, opened: true },
								ctx,
							),
						context,
					);
				}
				return undefined;
			},
		});
		let placesNow: () => readonly Place[] = () => [];
		let machinesNow: (context: Context) => Promise<readonly Static<typeof MachineRow>[]> = async () => [];
		thingHarness(self, ProjectKind, (things, { agent, here }) => {
			// The panel's, too: one living above the session, or a second one here, is not this session's.
			const project = firstProject(things.filter(({ depth }) => depth === 0));
			held = project?.thing;
			if (project === undefined) return {};
			const read = withTicks(project.ref, "read");
			placesNow = () => read?.places.value ?? [];
			machinesNow = (context) =>
				chord(async (ctx) => {
					// A list: followed for one look, then let go.
					const watch = await (await ctx.get(Machines, { workspace: here.info.value.workspace })).machines.watch(
						ctx,
					);
					await watch.stop();
					return watch.value.rows;
				}, context);
			return {
				description:
					"This session's project: the line each thread shows in the person's list, the project's files and shared memory, and worktrees for threads.",
				hooks: [neverWait, onlyPlaces, pullsOpened],
				tools: [
					noteTool(project.thing),
					addFilesTool(project.thing, locationOf),
					showArtifactTool(project.thing, () => here.info.value.workspace),
					...memoryTools(project.thing),
					...worktreeTools(async (conversation, folder, context) => {
						const at = locationOf(conversation);
						if (at === null || orchestrates(conversation) !== false) return;
						const configure = withTicks(agent, "configure");
						await configure?.moveLocation(
							{ conversation: conversationKey(conversation), location: { machine: at.machine, folder } },
							context,
						);
					}),
				],
				prompt: [
					{
						key: "project",
						render: ({ conversationId: asking }) => {
							const main = orchestrates(asking);
							if (main === undefined) return undefined;
							const own = locationOf(asking);
							return projectPrompt(
								main ? "orchestrator" : "thread",
								{
									instructions: read?.goal.value ?? "",
									memory: read?.memory.value ?? "",
									places: placesNow().map((place) => placeLine(place, threadsOn(place.machine))),
									own: own === null ? undefined : locationWords(own),
									vm: placesNow().some(({ machine, vms }) => vms && machine === own?.machine),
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

/** Sets the calling conversation's line in the project's list, and its steps. */
function noteTool(project: ProjectId) {
	return defineTool({
		name: NOTE,
		description: `Sets the line your thread shows in the person's list of threads: one plain sentence, at most ${NOTE_MAX} characters. \`status\` when your work rests: \`ready\` once there is a result for the person to look at, \`waiting\` while it waits for another thread or something outside; left out, none. \`pull_request\` is the GitHub address of one you opened or work on. The line and status replace those before. \`steps\` is your plan, in order, a few words each; \`done\` how many of them, from the first, are finished. Either stays until given again, so \`{ done: 2 }\` alone is a whole call.`,
		parameters: obj({
			line: opt(str({ min: 1, max: NOTE_MAX })),
			status: opt(oneOf("ready", "waiting")),
			pull_request: opt(PullUrl),
			steps: opt(Steps),
			done: opt(int({ min: 0, max: STEPS_MAX })),
		}),
		structuredOutputSchema: obj({}),
		execute: async ({ line, status, pull_request, steps, done }, api, context) => {
			if (status !== undefined && line === undefined)
				throw invalid("args", "projects: give the `line` that goes with the status");
			const conversation = conversationKey(api.conversationId);
			await chord(async (ctx) => {
				const write = await getThingWith(ProjectKind, project, "write", ctx);
				if (steps !== undefined || done !== undefined)
					await write.setPlan(
						{
							conversation,
							...(steps === undefined ? {} : { steps }),
							...(done === undefined ? {} : { done }),
						},
						ctx,
					);
				if (line !== undefined)
					await write.setNote({ conversation, line, ...(status === undefined ? {} : { status }) }, ctx);
				if (pull_request !== undefined) await write.addPulls({ conversation, pulls: [pull_request] }, ctx);
			}, context);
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
			"Adds files or folders to the project, where the person sees and opens them (the Project panel's Threads and Context tabs). `paths` are " +
			"full paths on the machine you work on. The files stay where they are, so keep them: a deleted one shows as missing.",
		parameters: obj({ paths: arr(str({ min: 1 }), { min: 1, max: FILES_AT_ONCE }) }),
		structuredOutputSchema: obj({}),
		execute: async ({ paths }, api, context) => {
			const machine = locationOf(api.conversationId)?.machine;
			if (machine === undefined) throw forbidden("projects: you work on no machine, so there is no file to add");
			const partial = paths.find((path) => !isFullPath(path));
			if (partial !== undefined) throw forbidden(`projects: "${partial}" is not a full path`);
			const files = paths.map((path) => ({ machine, path }));
			const conversation = conversationKey(api.conversationId);
			await chord(
				async (ctx) =>
					(await getThingWith(ProjectKind, project, "write", ctx)).addFiles({ files, conversation }, ctx),
				context,
			);
			return answered({});
		},
	});
}

/** Shows an artifact of the session in a custom view of the panel. */
function showArtifactTool(project: ProjectId, session: () => WorkspaceId) {
	return defineTool({
		name: SHOW_ARTIFACT,
		description:
			"Shows an artifact of this session (a document, a widget or a board, by its id) in a tab of its own in the " +
			"Project panel, a custom view: in the first one still empty, else in a new one. An artifact that has a tab " +
			"already keeps it. For what the person asked to have there, never for everything you make.",
		parameters: obj({ artifact: ThingId }),
		structuredOutputSchema: obj({}),
		execute: async ({ artifact: thing }, _api, context) => {
			await chord(async (ctx) => {
				const { located } = await ctx.get(Locate, { ...NOT_ASKED, workspace: session(), thing });
				const at = located.value;
				if (at.kind !== "ready" || (at.placement !== "here" && at.placement !== "above"))
					throw forbidden(`projects: there is no artifact ${thing} in this session`);
				const artifact = { thing, name: at.row.name.slice(0, 200) };
				await (await getThingWith(ProjectKind, project, "write", ctx)).showArtifact({ artifact }, ctx);
			}, context);
			return answered({});
		},
	});
}

/** The shared memory's tools: a line more, and a correction. */
function memoryTools(project: ProjectId) {
	return [
		defineTool({
			name: REMEMBER,
			description:
				"Adds one line to the project's shared memory, which the orchestrator and every thread read: a decision, a " +
				"requirement, a pitfall. Say it so that it stands alone.",
			parameters: obj({ line: str({ min: 1, max: 1_000 }) }),
			structuredOutputSchema: obj({}),
			execute: async ({ line }, _api, context) => {
				await chord(
					async (ctx) => (await getThingWith(ProjectKind, project, "write", ctx)).remember({ line }, ctx),
					context,
				);
				return answered({});
			},
		}),
		defineTool({
			name: EDIT_MEMORY,
			description:
				"Corrects the project's shared memory: replaces `old`, which must occur exactly once in it, by `new` (empty: drops it).",
			parameters: obj({ old: str({ min: 1 }), new: str() }),
			structuredOutputSchema: obj({}),
			execute: async (change, _api, context) => {
				await chord(
					async (ctx) => (await getThingWith(ProjectKind, project, "write", ctx)).editMemory(change, ctx),
					context,
				);
				return answered({});
			},
		}),
	];
}

/** Worktrees on the machine the calling conversation works on; `move` makes a thread work in another folder there. */
const worktreeTools = (
	move: (conversation: Parameters<typeof conversationKey>[0], folder: string, context: Context) => Promise<void>,
) => [
	defineTool({
		name: MAKE_WORKTREE,
		description:
			"Makes a git worktree on the machine you work on: a new branch from the remote's default branch, in a folder of its " +
			"own. A thread works in that folder from its next tool call on. `repo` is a folder in the repository, or its " +
			"GitHub address, which is cloned there once. `fresh: false`: the remote couldn't be reached, so it starts from " +
			"what was last fetched.",
		parameters: obj({
			repo: union([str({ pattern: REPO_PATTERN }), FilePath]),
			branch: str({ min: 1, max: 120, pattern: BRANCH_PATTERN }),
		}),
		structuredOutputSchema: obj({ folder: str(), base: str(), fresh: bool() }),
		execute: async ({ repo, branch }, { env, conversationId: caller }, context) => {
			if (env === undefined) throw forbidden("projects: you work on no machine");
			const made = await makeWorktree(env, repo, branch, context);
			await move(caller, made.folder, context);
			return answered(made);
		},
	}),
	defineTool({
		name: REMOVE_WORKTREE,
		description:
			"Removes a worktree made for a thread, once its work is merged or dropped. Refused while it holds uncommitted " +
			"changes; its branch stays. You then work in the repository's own folder.",
		parameters: obj({ folder: str({ min: 1 }) }),
		structuredOutputSchema: obj({}),
		execute: async ({ folder }, { env, conversationId: caller }, context) => {
			if (env === undefined) throw forbidden("projects: you work on no machine");
			await move(caller, await removeWorktree(env, folder, context), context);
			return answered({});
		},
	}),
];
