// The threads list as data: a project's threads by what they need from the person.

import { type EpochMs, matchesWords } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { SubagentRow } from "@earendil-works/pi-roam/v1/sessions";
import type { Notes } from "./contract.ts";

export type Group = "needs" | "failed" | "working" | "idle" | "resolved";

/** The groups in the order the panel shows them. */
export const GROUPS: readonly Group[] = ["needs", "failed", "working", "idle", "resolved"];

/** One thread as the panel lists it. */
export type Thread = {
	readonly conversation: ConversationKey;
	readonly name: string;
	readonly group: Group;
	/** What it waits for, else its own note. */
	readonly line: string | undefined;
	/** Durable's code of a failed run. */
	readonly reason: string | undefined;
	readonly at: EpochMs;
};

/** What the list is made of. */
export type ThreadSource = {
	readonly open: readonly SubagentRow[];
	readonly archived: readonly SubagentRow[];
	readonly notes: Notes;
	/** The question each conversation waits on a person for. */
	readonly questions: ReadonlyMap<string, string>;
};

/** Every thread by group, the newest activity first; only those matching `query` when it says something. */
export function threadGroups(source: ThreadSource, query = ""): ReadonlyMap<Group, readonly Thread[]> {
	const threads = [
		...source.open.map((row) => threadOf(row, source, false)),
		...source.archived.map((row) => threadOf(row, source, true)),
	]
		.filter(({ name, line }) => query.trim() === "" || matchesWords(`${name} ${line ?? ""}`, query))
		.sort((a, b) => b.at - a.at);
	return new Map(GROUPS.map((group) => [group, threads.filter((thread) => thread.group === group)]));
}

function threadOf(row: SubagentRow, { notes, questions }: ThreadSource, archived: boolean): Thread {
	const question = questions.get(row.conversation);
	return {
		conversation: row.conversation,
		name: row.name,
		group: archived ? "resolved" : question !== undefined ? "needs" : runGroup(row),
		line: (archived ? undefined : question) ?? notes[row.conversation]?.line,
		reason: row.run.kind === "failed" ? row.run.reason : undefined,
		at: row.lastActivityAt,
	};
}

/** A thread its worker has not reported yet is starting: it works. */
function runGroup(row: SubagentRow): Group {
	if (row.run.kind === "failed") return "failed";
	return row.run.kind === "busy" || row.lastActivityAt === 0 ? "working" : "idle";
}
