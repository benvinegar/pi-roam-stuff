// The threads list: which group a thread is in, the line it shows, search.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { SubagentRow } from "@earendil-works/pi-roam/v1/sessions";
import { projectPrompt, waitsForThread } from "../prompt.ts";
import { threadGroups } from "../threads.ts";

const row = (key: string, name: string, run: SubagentRow["run"], at: number): SubagentRow => ({
	conversation: key as ConversationKey,
	name,
	run,
	lastActivityAt: at as EpochMs,
	model: null,
	location: null,
	forked: false,
});

const source = {
	open: [
		row("2", "Render threads", { kind: "busy" }, 10),
		row("3", "Export comments", { kind: "idle" }, 20),
		row("4", "Test terminals", { kind: "idle" }, 30),
		row("5", "Write docs", { kind: "failed", reason: "model" }, 40),
		row("6", "Just started", { kind: "idle" }, 0),
	],
	archived: [row("7", "Data model", { kind: "idle" }, 5)],
	notes: { 3: { line: "Export works", at: 1 as EpochMs }, 4: { line: "Four layouts pass", at: 1 as EpochMs } },
	questions: new Map([
		["3", "Send resolved comments too?"],
		["7", "An old question"],
	]),
};
const tools = { spawn: "spawn", send: "send", stop: "stop", ask: "ask", note: "note", addFiles: "add" };

const names = (group: "needs" | "failed" | "working" | "idle" | "resolved", query?: string) =>
	threadGroups(source, query)
		.get(group)!
		.map(({ name }) => name);

it("groups threads by what they need", () => {
	assert.deepEqual(names("needs"), ["Export comments"]);
	assert.deepEqual(names("failed"), ["Write docs"]);
	assert.deepEqual(names("working"), ["Render threads", "Just started"]);
	assert.deepEqual(names("idle"), ["Test terminals"]);
	assert.deepEqual(names("resolved"), ["Data model"]);
});

it("shows the question over the note, and searches both names and lines", () => {
	assert.equal(threadGroups(source).get("needs")![0]!.line, "Send resolved comments too?");
	assert.deepEqual(names("idle", "layouts"), ["Test terminals"]);
	assert.deepEqual(names("working", "layouts"), []);
});

it("tells the two roles apart, and adds what a person gave the project only when there is some", () => {
	const nothing = { instructions: " ", pins: [], files: [] };
	assert.match(projectPrompt("orchestrator", nothing, tools), /you are its orchestrator/);
	assert.doesNotMatch(projectPrompt("orchestrator", nothing, tools), /as a person wrote them|Pinned in|Also added/);
	const context = { instructions: "Ship it", pins: ["/w/brief.md"], files: ["/w/a.png"] };
	assert.match(
		projectPrompt("thread", context, tools),
		/You are a thread[\s\S]*Ship it[\s\S]*Pinned[\s\S]*- \/w\/brief\.md[\s\S]*- \/w\/a\.png$/,
	);
});

it("knows the calls that would hold the orchestrator", () => {
	assert.equal(waitsForThread("spawn", { once: true }, tools), true);
	assert.equal(waitsForThread("send", { wait: true }, tools), true);
	assert.equal(waitsForThread("spawn", { wait: false }, tools), false);
	assert.equal(waitsForThread("other", { wait: true }, tools), false);
});
