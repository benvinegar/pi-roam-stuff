// Which tabs a dashboard's panel has and where a new one goes: plain data and pure functions over the pane tree of Pi
// Roam's own tab layout (`PaneLayout`).
//
// These rules follow Pi Roam 1.12's `plugins/coding/area-grid.ts` (`paneOfView`, `openView`, `closeViews`,
// `parseAreaGrid`), which keeps them to itself. They differ on purpose in one: Pi keeps the chat alone in its group and
// splits off whatever opens from it, here a new tab goes beside the chat, in its group. Once Pi's session frame can do
// that, `SessionFrame` replaces this file and `panel.tsx`.

import type { ThingId } from "@earendil-works/pi-roam/v1";
import {
	activatePane,
	closePanes,
	groupOf,
	groupsOf,
	keepPane,
	keepPanes,
	openPending,
	type PaneGroupId,
	type PaneId,
	type PaneNode,
	panesOf,
	paneTree,
	parsePaneTree,
	splitPane,
} from "@earendil-works/pi-roam/v1/web/layout";
import type { SideTabs } from "@earendil-works/pi-roam/v1/web/transcript";

/** A tab a person or the agent opened: a pane plugins offer for sessions, or a thing; `piece`: where in it they are. */
export type Tab =
	| { readonly kind: "part"; readonly part: string; readonly tabs: SideTabs; readonly piece: readonly string[] }
	| { readonly kind: "thing"; readonly thing: ThingId; readonly piece: readonly string[] };

/** A dashboard's layout: the dashboard and the panel's tabs in the tree, and those not looked at since they opened. */
export type Panel = {
	readonly tree: PaneNode;
	readonly tabs: Readonly<Record<PaneId, Tab>>;
	readonly unseen: readonly PaneId[];
};

/** The dashboard's pane and the chat's: always in the tree, neither can be closed. */
export const DASHBOARD = "dashboard" as PaneId;
export const CHAT = "chat" as PaneId;

const FIXED: readonly PaneId[] = [DASHBOARD, CHAT];

/** The dashboard, with the chat in a group to its right. */
export const FRESH: Panel = { tree: freshTree(), tabs: {}, unseen: [] };

function freshTree(): PaneNode {
	const one = paneTree([DASHBOARD, CHAT]);
	const split = splitPane(activatePane(one, DASHBOARD), CHAT, one.paneGroup, "right");
	return split.kind === "split" ? { ...split, sizes: [0.64, 0.36] } : split;
}

/** A tab's pane id: one per pane or thing, one per piece for a pane with a tab per piece (an open file). */
export function paneOf(tab: Tab): PaneId {
	if (tab.kind === "thing") return `thing:${tab.thing}` as PaneId;
	const piece = tab.tabs === "one" ? [] : tab.piece.map(encodeURIComponent);
	return `side:${[tab.part, ...piece].join("/")}` as PaneId;
}

/**
 * `panel` with `tab` opened: where it is already, else as the last tab of group `into` (the + pressed), else beside
 * other tabs of its pane, else beside the chat. `show` puts it in front; `pending` opens it in place of the group's
 * last preview.
 */
export function openTab(
	panel: Panel,
	tab: Tab,
	{ show, pending = false, into }: { readonly show: boolean; readonly pending?: boolean; readonly into?: PaneGroupId },
): Panel {
	const pane = paneOf(tab);
	const tabs = { ...panel.tabs, [pane]: tab };
	if (groupOf(panel.tree, pane) !== undefined) {
		const shown = show ? activatePane(panel.tree, pane) : panel.tree;
		return { ...panel, tabs, tree: pending ? shown : keepPane(shown, pane) };
	}
	const unseen = show ? panel.unseen : [...panel.unseen, pane];
	const groups = groupsOf(panel.tree);
	const group =
		groups.find((each) => each.paneGroup === into) ??
		groups.find((each) => each.tabs.some((open) => samePane(panel.tabs[open], tab))) ??
		groupOf(panel.tree, CHAT);
	// The chat is always there.
	if (group === undefined) return panel;
	if (pending) {
		const { tree, replaced } = openPending(panel.tree, pane, group.paneGroup);
		return replaced === null ? { tree, tabs, unseen } : without({ tree, tabs, unseen }, [replaced]);
	}
	return { tabs, unseen, tree: withTab(panel.tree, group.paneGroup, pane, show) };
}

function samePane(open: Tab | undefined, tab: Tab): boolean {
	return open?.kind === "part" && tab.kind === "part" && open.part === tab.part;
}

function withTab(tree: PaneNode, group: PaneGroupId, pane: PaneId, show: boolean): PaneNode {
	if (tree.kind === "split")
		return { ...tree, children: tree.children.map((child) => withTab(child, group, pane, show)) };
	if (tree.paneGroup !== group) return tree;
	return { ...tree, tabs: [...tree.tabs, pane], active: show ? pane : tree.active };
}

/** `panel` without the tabs `closed`, and which pane has the focus after. The dashboard and the chat stay. */
export function closeTabs(
	panel: Panel,
	closed: readonly PaneId[],
	focused: PaneId,
): { readonly panel: Panel; readonly focus: PaneId } {
	const gone = closed.filter((pane) => !FIXED.includes(pane));
	const { tree, focus } = closePanes(panel.tree, gone, focused);
	return { panel: without({ ...panel, tree }, gone), focus: focus ?? CHAT };
}

function without(panel: Panel, gone: readonly PaneId[]): Panel {
	return {
		tree: panel.tree,
		// The record's keys are its tabs' pane ids.
		tabs: Object.fromEntries(Object.entries(panel.tabs).filter(([pane]) => !gone.includes(pane as PaneId))),
		unseen: panel.unseen.filter((pane) => !gone.includes(pane)),
	};
}

/** `panel` with `pane` looked at. */
export function seenTab(panel: Panel, pane: PaneId): Panel {
	return panel.unseen.includes(pane) ? { ...panel, unseen: panel.unseen.filter((each) => each !== pane) } : panel;
}

/** A stored layout read back, whatever wrote it: only tabs both the tree and the record name; `undefined`: none. */
export function parsePanel(value: unknown): Panel | undefined {
	const { tree: storedTree, tabs: storedTabs, unseen } = record(value) ?? {};
	const parsed = parsePaneTree(storedTree);
	if (parsed === undefined) return undefined;
	const read = Object.fromEntries(
		Object.entries(record(storedTabs) ?? {}).flatMap(([pane, stored]) => {
			const tab = parseTab(stored);
			return tab !== undefined && paneOf(tab) === pane ? [[pane, tab]] : [];
		}),
	);
	const tree = keepPanes(parsed, (pane) => FIXED.includes(pane) || Object.hasOwn(read, pane));
	if (tree === null || FIXED.some((pane) => groupOf(tree, pane) === undefined)) return undefined;
	const open = panesOf(tree);
	return {
		tree,
		tabs: Object.fromEntries(Object.entries(read).filter(([pane]) => open.includes(pane as PaneId))),
		unseen: Array.isArray(unseen) ? open.filter((pane) => unseen.includes(pane)) : [],
	};
}

function parseTab(value: unknown): Tab | undefined {
	const { kind, part, tabs, thing, piece } = record(value) ?? {};
	if (!Array.isArray(piece) || !piece.every((segment) => typeof segment === "string")) return undefined;
	if (kind === "part")
		return typeof part === "string" && (tabs === "one" || tabs === "each") ? { kind, part, tabs, piece } : undefined;
	// A thing's id this code stored.
	return kind === "thing" && typeof thing === "string" ? { kind, thing: thing as ThingId, piece } : undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
	return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
}
