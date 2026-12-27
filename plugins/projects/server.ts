// The project kind on the server: its goal and notes, two values the base stores and retires with the project; the
// "listed" mark and the Selection the sidebar shows.
// roam-test: keeps no state

import { defineFacet, type EpochMs, str } from "@earendil-works/pi-roam/v1";
import { serveMarks, serveSelections, thingServer } from "@earendil-works/pi-roam/v1/server";
import { GOAL_MAX, Listed, Notes, ProjectKind, ProjectSessions } from "./contract.ts";
import { projectsPlugin } from "./plugin.ts";

/** How many threads' notes a project keeps, the newest: a long project's old ones go. */
const NOTES_KEPT = 200;

const Goal = projectsPlugin.thingValue(ProjectKind, "goal", {
	version: 1,
	schema: str({ max: GOAL_MAX }),
	empty: "",
});

const StoredNotes = projectsPlugin.thingValue(ProjectKind, "notes", { version: 1, schema: Notes, empty: {} });

export default defineFacet((host) => {
	serveMarks(host, [Listed]);
	serveSelections(host, [ProjectSessions]);
	thingServer(host, ProjectKind, {
		values: [Goal, StoredNotes],
		implement: ({ thing, self }) => {
			const goal = Goal.at(self, thing);
			const notes = StoredNotes.at(self, thing);
			return {
				goal: () => goal.value,
				notes: () => notes.value,
				setGoal: async ({ goal: text }, ctx) => {
					await goal.update(() => text, ctx);
					return null;
				},
				setNote: async ({ conversation, line }, ctx) => {
					const at = Date.now() as EpochMs;
					await notes.update((before) => newest({ ...before, [conversation]: { line, at } }), ctx);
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
