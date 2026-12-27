// The project kind (`benv.projects.project`): one lives in a session and makes that session a project's orchestrator.
// It holds the instructions a person writes (`goal`, their name in 0.1.0), a one-line note per thread, the files added
// to the project from anywhere on a machine, and what is pinned. Threads are the session's subagents, so nothing
// about them but the note is kept here: running, failed and resolved (archived) are the sessions plugin's.
// Data only: every facet imports it.

import {
	arr,
	bool,
	type EpochMs,
	editor,
	type IdOf,
	int,
	lit,
	map,
	marked,
	method,
	obj,
	participant,
	type Static,
	str,
	ThingId,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { FilePath } from "@earendil-works/pi-roam/v1/files";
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

/** How many files a project keeps, the newest, and how many one call adds. */
export const FILES_KEPT = 200;
export const FILES_AT_ONCE = 50;

/** How many pins a project keeps, the newest: each is in every request of its agents. */
export const PINS_KEPT = 30;

/** A file or a folder added to the project: where it is. What it is, its size and its time are read from the machine. */
export const ProjectFile = obj({ machine: MachineId, path: FilePath });

/** A file or a folder added to the project (see `ProjectFile`). */
export type ProjectFile = Static<typeof ProjectFile>;

/** What is pinned: a file or folder, or a thing of the session with its name when it was pinned. */
export const Pin = union([
	obj({ kind: lit("file"), file: ProjectFile }),
	obj({ kind: lit("thing"), thing: ThingId, name: str({ max: 200 }) }),
]);

/** What is pinned (see `Pin`). */
export type Pin = Static<typeof Pin>;

/** A project: its instructions, its threads' notes, its added files and its pins. */
export const ProjectKind = projectsPlugin.thing("project", {
	version: 1,
	make: { atLeast: editor },
	state: { goal: str({ max: GOAL_MAX }), notes: Notes, files: arr(ProjectFile), pins: arr(Pin) },
	methods: {
		setGoal: method(obj({ goal: str({ max: GOAL_MAX }) })),
		/** Sets one thread's note; the others stay. */
		setNote: method(obj({ conversation: ConversationKey, line: str({ min: 1, max: NOTE_MAX }) })),
		/** Adds files or folders; one there already moves to the end. */
		addFiles: method(obj({ files: arr(ProjectFile, { max: FILES_AT_ONCE }) })),
		/** Takes a file off the project (and off its pins); the file itself stays. */
		removeFile: method(obj({ file: ProjectFile })),
		/** Pins something, or takes its pin off. */
		setPin: method(obj({ pin: Pin, pinned: bool() })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["goal", "notes", "files", "pins"], atLeast: viewer },
		write: {
			label: messages.message("tickNote"),
			for: "agents",
			gives: ["read", "setNote", "addFiles"],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: ["read", "setGoal", "addFiles", "removeFile", "setPin"],
			atLeast: editor,
		},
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

/** Everything living in a session, the newest first: the page picks what people open (documents, widgets, boards). */
export const SessionItems = projectsPlugin.selection("session-items", {
	kinds: "all",
	depth: "here",
	sort: [{ by: "touchedAt", dir: "desc" }],
});
