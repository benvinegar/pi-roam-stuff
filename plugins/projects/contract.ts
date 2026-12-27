// The project kind (`benv.projects.project`): one lives in a session and makes that session a project's orchestrator.
// It holds the goal a person writes and a one-line note per thread. Threads are the session's subagents, so nothing
// about them but the note is kept here: running, failed and resolved (archived) are the sessions plugin's.
// Data only: every facet imports it.

import {
	bool,
	type EpochMs,
	editor,
	type IdOf,
	int,
	map,
	marked,
	method,
	obj,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { projectsPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/** The longest note: one line in the panel. */
export const NOTE_MAX = 160;

/** The longest goal. It is in every request of the orchestrator and its threads. */
export const GOAL_MAX = 4_000;

/** Each thread's note by its conversation, and when it was written. */
export const Notes = map(obj({ line: str({ max: NOTE_MAX }), at: int<EpochMs>({ min: 0 }) }));

/** Each thread's note (see `Notes`). */
export type Notes = Static<typeof Notes>;

/** A project: its goal and its threads' notes. */
export const ProjectKind = projectsPlugin.thing("project", {
	version: 1,
	make: { atLeast: editor },
	state: { goal: str({ max: GOAL_MAX }), notes: Notes },
	methods: {
		setGoal: method(obj({ goal: str({ max: GOAL_MAX }) })),
		/** Sets one thread's note; the others stay. */
		setNote: method(obj({ conversation: ConversationKey, line: str({ min: 1, max: NOTE_MAX }) })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["goal", "notes"], atLeast: viewer },
		write: { label: messages.message("tickNote"), for: "agents", gives: ["read", "setNote"], atLeast: participant },
		edit: { label: messages.message("tickEdit"), for: "people", gives: ["read", "setGoal"], atLeast: editor },
	},
});

/** A project's id. */
export type ProjectId = IdOf<typeof ProjectKind>;

/** Whether a person lists a session under Projects in their sidebar. */
export const Listed = projectsPlugin.mark("listed", bool(), false);

/** The sessions a person lists as projects, the newest activity first. */
export const ProjectSessions = projectsPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: marked(Listed, true),
	sort: [{ by: "touchedAt", dir: "desc" }],
});
