// The project kind on the server: its instructions, notes, files and pins, values the base stores and retires with the project; the
// "listed" mark and the Selection the sidebar shows.
// roam-test: keeps no state

import { arr, defineFacet, type EpochMs, str } from "@earendil-works/pi-roam/v1";
import { serveMarks, serveSelections, thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	FILES_KEPT,
	GOAL_MAX,
	Listed,
	Notes,
	PINS_KEPT,
	Pin,
	ProjectFile,
	ProjectKind,
	ProjectSessions,
	SessionItems,
} from "./contract.ts";
import { sameFile, samePin } from "./items.ts";
import { projectsPlugin } from "./plugin.ts";

/** How many threads' notes a project keeps, the newest: a long project's old ones go. */
const NOTES_KEPT = 200;

const Goal = projectsPlugin.thingValue(ProjectKind, "goal", {
	version: 1,
	schema: str({ max: GOAL_MAX }),
	empty: "",
});

const StoredNotes = projectsPlugin.thingValue(ProjectKind, "notes", { version: 1, schema: Notes, empty: {} });

const Files = projectsPlugin.thingValue(ProjectKind, "files", { version: 1, schema: arr(ProjectFile), empty: [] });

const Pins = projectsPlugin.thingValue(ProjectKind, "pins", { version: 1, schema: arr(Pin), empty: [] });

export default defineFacet((host) => {
	serveMarks(host, [Listed]);
	serveSelections(host, [ProjectSessions, SessionItems]);
	thingServer(host, ProjectKind, {
		values: [Goal, StoredNotes, Files, Pins],
		implement: ({ thing, self }) => {
			const goal = Goal.at(self, thing);
			const notes = StoredNotes.at(self, thing);
			const files = Files.at(self, thing);
			const pins = Pins.at(self, thing);
			return {
				goal: () => goal.value,
				notes: () => notes.value,
				files: () => files.value,
				pins: () => pins.value,
				setGoal: async ({ goal: text }, ctx) => {
					await goal.update(() => text, ctx);
					return null;
				},
				setNote: async ({ conversation, line }, ctx) => {
					const at = Date.now() as EpochMs;
					await notes.update((before) => newest({ ...before, [conversation]: { line, at } }), ctx);
					return null;
				},
				addFiles: async ({ files: added }, ctx) => {
					await files.update((before) => {
						const kept = before.filter((file) => !added.some((one) => sameFile(file, one)));
						return [...kept, ...added].slice(-FILES_KEPT);
					}, ctx);
					return null;
				},
				removeFile: async ({ file }, ctx) => {
					await files.update((before) => before.filter((one) => !sameFile(one, file)), ctx);
					await pins.update((before) => before.filter((pin) => !samePin(pin, { kind: "file", file })), ctx);
					return null;
				},
				setPin: async ({ pin, pinned }, ctx) => {
					await pins.update((before) => {
						const others = before.filter((one) => !samePin(one, pin));
						return pinned ? [...others, pin].slice(-PINS_KEPT) : others;
					}, ctx);
					return null;
				},
			};
		},
	});
});

/** `notes`, only the newest `NOTES_KEPT`. */
function newest(notes: Notes): Notes {
	const entries = Object.entries(notes);
	if (entries.length <= NOTES_KEPT) return notes;
	return Object.fromEntries(entries.sort(([, a], [, b]) => b.at - a.at).slice(0, NOTES_KEPT));
}
