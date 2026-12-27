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
	OUTPUTS_KEPT,
	Outputs,
	PINS_KEPT,
	Pin,
	ProjectFile,
	ProjectKind,
	ProjectSessions,
	PULLS_KEPT,
	Pulls,
	SessionItems,
} from "./contract.ts";
import { sameFile, samePin } from "./items.ts";
import { projectsPlugin } from "./plugin.ts";
import { readPulls } from "./pulls.ts";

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

const StoredOutputs = projectsPlugin.thingValue(ProjectKind, "outputs", { version: 1, schema: Outputs, empty: {} });

const StoredPulls = projectsPlugin.thingValue(ProjectKind, "pulls", { version: 1, schema: Pulls, empty: {} });

/** How long a pull request's state holds before it is asked for again. */
const PULL_LASTS_MS = 60_000;

export default defineFacet((host) => {
	serveMarks(host, [Listed]);
	serveSelections(host, [ProjectSessions, SessionItems]);
	thingServer(host, ProjectKind, {
		values: [Goal, StoredNotes, Files, Pins, StoredOutputs, StoredPulls],
		implement: ({ thing, self }) => {
			const goal = Goal.at(self, thing);
			const notes = StoredNotes.at(self, thing);
			const files = Files.at(self, thing);
			const pins = Pins.at(self, thing);
			const outputs = StoredOutputs.at(self, thing);
			const pulls = StoredPulls.at(self, thing);
			/** Changes one thread's outputs. */
			const change = (
				conversation: string,
				to: (before: Outputs[string]) => Outputs[string],
				ctx: Parameters<typeof outputs.update>[1],
			) =>
				outputs.update((all) => {
					const next = to(all[conversation] ?? { files: [], pulls: [] });
					// The newest thread last, so the oldest go first.
					const { [conversation]: _, ...others } = all;
					return Object.fromEntries([...Object.entries(others), [conversation, next]].slice(-NOTES_KEPT));
				}, ctx);
			return {
				outputs: () => outputs.value,
				pulls: () => pulls.value,
				goal: () => goal.value,
				notes: () => notes.value,
				files: () => files.value,
				pins: () => pins.value,
				setGoal: async ({ goal: text }, ctx) => {
					await goal.update(() => text, ctx);
					return null;
				},
				setNote: async ({ conversation, line, status }, ctx) => {
					const at = Date.now() as EpochMs;
					await notes.update((before) => newest({ ...before, [conversation]: { line, at } }), ctx);
					await change(
						conversation,
						({ files, pulls }) => ({ files, pulls, ...(status === undefined ? {} : { status }) }),
						ctx,
					);
					return null;
				},
				addFiles: async ({ files: added, conversation }, ctx) => {
					await files.update((before) => {
						const kept = before.filter((file) => !added.some((one) => sameFile(file, one)));
						return [...kept, ...added].slice(-FILES_KEPT);
					}, ctx);
					if (conversation !== undefined)
						await change(
							conversation,
							(before) => ({
								...before,
								files: [
									...before.files.filter((file) => !added.some((one) => sameFile(file, one))),
									...added,
								].slice(-OUTPUTS_KEPT),
							}),
							ctx,
						);
					return null;
				},
				addPulls: async ({ conversation, pulls: added }, ctx) => {
					await change(
						conversation,
						(before) => ({ ...before, pulls: [...new Set([...before.pulls, ...added])].slice(-PULLS_KEPT) }),
						ctx,
					);
					return null;
				},
				refreshPulls: async (_args, ctx) => {
					const now = Date.now() as EpochMs;
					const named = new Set(Object.values(outputs.value.value).flatMap((output) => output.pulls));
					const due = [...named].filter((url) => {
						const known = pulls.value.value[url];
						return known === undefined || (known.is.state !== "merged" && now - known.at >= PULL_LASTS_MS);
					});
					if (due.length === 0) return null;
					const read = [...(await readPulls(due))].map(([url, is]) => [url, { is, at: now }] as const);
					await pulls.update((before) => {
						const kept = Object.entries(before).filter(([url]) => named.has(url));
						return { ...Object.fromEntries(kept), ...Object.fromEntries(read) };
					}, ctx);
					return null;
				},
				removeFile: async ({ file }, ctx) => {
					await files.update((before) => before.filter((one) => !sameFile(one, file)), ctx);
					await outputs.update(
						(all) =>
							Object.fromEntries(
								Object.entries(all).map(([key, output]) => [
									key,
									{ ...output, files: output.files.filter((one) => !sameFile(one, file)) },
								]),
							),
						ctx,
					);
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
