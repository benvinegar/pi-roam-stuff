// Where a dashboard's tabs open and go, without a page: beside the chat, never a split; the dashboard and the chat
// can't be closed; a stored layout read back drops what doesn't fit.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { groupOf, groupsOf, type PaneId, splitPane } from "@earendil-works/pi-roam/v1/web/layout";
import {
	CHAT,
	closeTabs,
	DASHBOARD,
	FRESH,
	openTab,
	type Panel,
	paneOf,
	parsePanel,
	seenTab,
	type Tab,
} from "../panel-rules.ts";

const part = (name: string, piece: readonly string[] = [], tabs: "one" | "each" = "one"): Tab => ({
	kind: "part",
	part: name,
	tabs,
	piece,
});
const FILES = part("pi.files.pane");
const TERMINALS = part("pi.terminals.pane");
const file = (path: string) => part("pi.files.file", [path], "each");
const beside = (panel: Panel) => groupOf(panel.tree, CHAT)?.tabs;
const inFront = (panel: Panel) => groupOf(panel.tree, CHAT)?.active;

it("opens tabs in the chat's group, in order, and never splits", () => {
	assert.deepEqual(
		groupsOf(FRESH.tree).map(({ tabs }) => tabs),
		[[DASHBOARD], [CHAT]],
	);
	const one = openTab(FRESH, FILES, { show: true });
	const two = openTab(one, TERMINALS, { show: true, into: groupOf(one.tree, CHAT)!.paneGroup });
	assert.deepEqual(beside(two), [CHAT, paneOf(FILES), paneOf(TERMINALS)]);
	assert.equal(groupsOf(two.tree).length, 2);
	assert.equal(inFront(two), paneOf(TERMINALS));
	// Open already: only shown.
	assert.deepEqual(beside(openTab(two, FILES, { show: true })), beside(two));
	assert.equal(inFront(openTab(two, FILES, { show: true })), paneOf(FILES));
});

it("leaves what an agent opens behind the tab shown, marked new until it is looked at", () => {
	const panel = openTab(FRESH, { kind: "thing", thing: "t1" as ThingId, piece: [] }, { show: false });
	assert.equal(inFront(panel), CHAT);
	assert.deepEqual(panel.unseen, ["thing:t1"]);
	assert.deepEqual(seenTab(panel, "thing:t1" as PaneId).unseen, []);
});

it("puts a file beside the other files, a preview in the last preview's place", () => {
	const files = openTab(FRESH, file("a/b.ts"), { show: true });
	const moved = {
		...files,
		tree: splitPane(files.tree, paneOf(file("a/b.ts")), groupOf(files.tree, CHAT)!.paneGroup, "bottom"),
	};
	const next = openTab(moved, file("c.ts"), { show: true, pending: true });
	assert.deepEqual(groupOf(next.tree, paneOf(file("c.ts")))?.tabs, [paneOf(file("a/b.ts")), paneOf(file("c.ts"))]);
	const last = openTab(next, file("d.ts"), { show: true, pending: true });
	assert.equal(groupOf(last.tree, paneOf(file("c.ts"))), undefined);
	assert.deepEqual(Object.keys(last.tabs), [paneOf(file("a/b.ts")), paneOf(file("d.ts"))]);
});

it("closes tabs, but not the dashboard or the chat", () => {
	const panel = openTab(FRESH, FILES, { show: true });
	const closed = closeTabs(panel, [paneOf(FILES), CHAT, DASHBOARD], paneOf(FILES));
	assert.deepEqual(
		groupsOf(closed.panel.tree).map(({ tabs }) => tabs),
		[[DASHBOARD], [CHAT]],
	);
	assert.equal(closed.focus, CHAT);
	assert.deepEqual(closed.panel.tabs, {});
});

it("reads a stored layout back, without tabs it can't name", () => {
	const panel = openTab(openTab(FRESH, FILES, { show: true }), file("a/b.ts"), { show: false });
	assert.deepEqual(parsePanel(JSON.parse(JSON.stringify(panel))), panel);
	const { [paneOf(FILES)]: _, ...others } = panel.tabs;
	assert.deepEqual(beside(parsePanel({ ...panel, tabs: others })!), [CHAT, paneOf(file("a/b.ts"))]);
	assert.equal(parsePanel({ ...panel, tree: groupOf(FRESH.tree, DASHBOARD) }), undefined, "no chat");
	assert.equal(parsePanel("nonsense"), undefined);
});
