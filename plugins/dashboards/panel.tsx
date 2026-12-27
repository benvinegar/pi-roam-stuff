// A dashboard with its panel of tabs, drawn by Pi Roam's own tab layout (`PaneLayout`: tabs, drags, splits, dividers; on
// a phone its session tab strip, `SessionStripView`). The dashboard is one pane; the chat is the panel's first tab; the others are the panes Pi
// Roam and its plugins offer for a session (`SessionParts`) and the session's things. What a tab opens from here opens
// here too (`SessionSideProvider`). The rules are `panel-rules.ts`'s, whose head says when both files can go.

import { Button, IconButton, Tabs } from "@earendil-works/elanor-react";
import { type SessionId, type ThingId, ThingPlace } from "@earendil-works/pi-roam/v1";
import { ShownThings } from "@earendil-works/pi-roam/v1/harness";
import {
	AddIcon,
	AddThing,
	ArrowBackIcon,
	ChatBubbleIcon,
	DockToRightIcon,
	HostedView,
	Menu,
	NotAvailable,
	plugin,
	type SidePartToken,
	useEvents,
	useHeld,
	useKindIcon,
	useManagedThings,
	useMessages,
	useMessageText,
	useNarrowViewport,
	usePageSlot,
	useRegistry,
	useTargetNames,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { SessionStripView, type SessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import {
	applyPaneEdit,
	groupOf,
	type Pane,
	type PaneGroupId,
	type PaneId,
	PaneLayout,
	PaneShown,
	panesOf,
	usePaneShown,
	zoomedGroup,
	zoomPane,
} from "@earendil-works/pi-roam/v1/web/layout";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { ConversationCommands, SubagentPane } from "@earendil-works/pi-roam/v1/web/subagents";
import {
	type OpenConversation,
	OpenConversationProvider,
	SessionCommands,
	type SessionPart,
	SessionParts,
	type SessionSide,
	SessionSideProvider,
	type SideOpenOptions,
} from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useEffectEvent,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { DashboardKind } from "./contract.ts";
import styles from "./dashboards.module.css";
import { useFillMain } from "./fill-main.ts";
import { messages } from "./messages.ts";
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
} from "./panel-rules.ts";

type SidePart = Extract<SessionPart, { readonly slot: "side" }>;

/** Each dashboard's layout and open tabs, per person and device. */
const Panels = plugin("benv.dashboards").pageSlot<Panel>("panel", {
	initial: FRESH,
	stored: { version: 1, parse: parsePanel },
});

/** The least width that holds the dashboard and its panel side by side. */
const BOTH_FIT = 640;

const NONE = [] as const;
const MAKES = ["makes"] as const;
const PLACE = ["workspace"] as const;
const HERE = { from: "here" } as const;

export function DashboardPanel({
	session,
	dashboard,
	shown,
	title,
	content,
	controls,
	invitation,
	chat,
}: {
	readonly session: SessionId;
	readonly dashboard: ThingId;
	/** The artifact on the dashboard: opening it leads there instead of to a tab. */
	readonly shown: ThingId | undefined;
	readonly title: string;
	readonly content: ReactNode;
	readonly controls: ReactNode;
	/** What an empty dashboard says. Where only one tab shows at a time it stands above the chat. */
	readonly invitation: ReactNode | undefined;
	readonly chat: ReactNode;
}) {
	const { t } = useMessages(messages);
	const text = useMessageText();
	const phone = useNarrowViewport();
	const box = useRef<HTMLDivElement>(null);
	useFillMain(box);
	const width = useWidth(box);
	const cramped = !phone && width !== undefined && width < BOTH_FIT;
	const empty = invitation !== undefined;
	const [panel, setPanel] = usePageSlot(Panels, dashboard);
	const [chosen, setChosen] = useState<PaneId>();
	const oneAtATime = phone || cramped;
	const alone = !empty && zoomedGroup(panel.tree)?.tabs.includes(DASHBOARD) === true;
	const front = groupOf(panel.tree, CHAT)?.active ?? CHAT;
	const resting = (oneAtATime && !empty) || alone ? DASHBOARD : front;
	const focused = chosen !== undefined && groupOf(panel.tree, chosen) !== undefined ? chosen : resting;

	const parts = useRegistry(SessionParts);
	const sides = useMemo(
		() => new Map((parts ?? []).flatMap((part) => (part.slot === "side" ? [[part.part, part] as const] : []))),
		[parts],
	);
	const conversation = useMainConversation(session);
	const main = conversation.kind === "ready" ? conversation.main : undefined;

	const show = useCallback(
		(pane: PaneId) => {
			setChosen(pane);
			setPanel((now) => ({ ...now, tree: applyPaneEdit(now.tree, { kind: "activate", pane }) }));
		},
		[setPanel],
	);
	const open = useCallback(
		(tab: Tab, options: SideOpenOptions | undefined, into?: PaneGroupId) => {
			const front = options?.focus !== false;
			if (tab.kind === "thing" && (tab.thing === shown || tab.thing === dashboard)) {
				if (front) show(DASHBOARD);
				return;
			}
			setPanel((now) => {
				// One open already stays where the person was in it, unless a place in it was asked for.
				const last = now.tabs[paneOf(tab)]?.piece;
				const at = tab.piece.length === 0 && last !== undefined ? { ...tab, piece: last } : tab;
				return openTab(now, at, { show: front, pending: options?.pending === true, into });
			});
			if (front) setChosen(paneOf(tab));
		},
		[dashboard, setPanel, show, shown],
	);
	const openPart = useCallback(
		(part: string, value: unknown, options?: SideOpenOptions, into?: PaneGroupId) => {
			const side = sides.get(part);
			if (side === undefined) return;
			open(
				{ kind: "part", part, tabs: side.tabs, piece: value === undefined ? [] : side.pieceOf(value) },
				options,
				into,
			);
		},
		[open, sides],
	);
	const area = useId();
	const side = useMemo<SessionSide>(
		() => ({
			area,
			open: (target: SidePartToken<unknown> | ThingId, value?: unknown, options?: SideOpenOptions) => {
				// Its two forms: a thing's id and options, or a pane's token, value and options.
				if (typeof target === "string") open({ kind: "thing", thing: target, piece: [] }, value as SideOpenOptions);
				else openPart(target.part, value, options);
			},
		}),
		[area, open, openPart],
	);
	useAgentOpens(session, side);
	const openConversation = useCallback<OpenConversation>(
		(asked) => (asked === main ? show(CHAT) : side.open(SubagentPane, asked)),
		[main, show, side],
	);

	const entries = useMemo(
		() => (Object.entries(panel.tabs) as [PaneId, Tab][]).map(([pane, tab]) => ({ pane, tab })),
		[panel.tabs],
	);
	const things = useMemo(() => entries.flatMap(({ tab }) => (tab.kind === "thing" ? [tab.thing] : [])), [entries]);
	const thingNames = useTargetNames({ things });
	const [names, setNames] = useState<Readonly<Record<string, string>>>({});
	const onName = useCallback(
		(pane: PaneId, name: string | undefined) =>
			setNames((now) => {
				if (now[pane] === name) return now;
				const { [pane]: _, ...others } = now;
				return name === undefined ? others : { ...others, [pane]: name };
			}),
		[],
	);
	const panes = useMemo<readonly Pane[]>(
		() => [
			// Kept mounted: a widget's state lives in its frame.
			{
				pane: DASHBOARD,
				title,
				closable: false,
				keepMounted: true,
				content,
				...(phone ? { header: controls } : {}),
			},
			{
				pane: CHAT,
				title: t("chat"),
				closable: false,
				content: chat,
				...(oneAtATime && empty ? { header: invitation } : {}),
			},
			...entries.flatMap(({ pane, tab }): Pane[] => {
				const part = tab.kind === "part" ? sides.get(tab.part) : undefined;
				// Its plugin is off: the tab is back with it.
				if (tab.kind === "part" && part === undefined) return [];
				return [
					{
						pane,
						title:
							(tab.kind === "thing" ? thingNames.things.get(tab.thing)?.name : undefined) ??
							names[pane] ??
							part?.tabTitle(tab.piece) ??
							(part === undefined ? t("loading") : text(part.title)),
						...(part === undefined ? {} : { icon: part.icon }),
						closable: true,
						unseen: panel.unseen.includes(pane),
						keepMounted: part?.keepMounted ?? true,
						content: (
							<TabContent
								onPiece={(piece, how) => {
									const moved = { ...tab, piece };
									// With a tab per piece, another piece is another tab.
									if (paneOf(moved) !== pane) open(moved, undefined);
									else setPanel((now) => ({ ...now, tabs: { ...now.tabs, [pane]: moved } }));
									if (how === "push") setChosen(paneOf(moved));
								}}
								onSeen={() => setPanel((now) => seenTab(now, pane))}
								part={part}
								session={session}
								tab={tab}
								unseen={panel.unseen.includes(pane)}
							/>
						),
					},
				];
			}),
		],
		[
			title,
			content,
			controls,
			phone,
			t,
			chat,
			oneAtATime,
			empty,
			invitation,
			entries,
			sides,
			thingNames,
			names,
			text,
			panel.unseen,
			session,
			open,
			setPanel,
		],
	);

	// The layout leaves its row of tabs where it is scrolled; in a narrow panel a tab just opened would be out of sight.
	const focusedTitle = panes.find(({ pane }) => pane === focused)?.title;
	// biome-ignore lint/correctness/useExhaustiveDependencies: a title read late changes where its tab ends.
	useEffect(() => {
		box.current
			?.querySelector(`[data-pane-tab="${CSS.escape(focused)}"]`)
			?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [focused, focusedTitle]);

	const [adding, setAdding] = useState<{ readonly into: PaneGroupId | undefined }>();
	const close = (closed: readonly PaneId[]) => {
		const next = closeTabs(panel, closed, focused);
		setPanel((now) => closeTabs(now, closed, focused).panel);
		if (next.focus !== focused) show(next.focus);
	};
	const add = useAddable(session, sides, panel, shown);
	const addTo = (into: PaneGroupId | undefined) => ({
		...add,
		open: (pick: Parameters<SessionTabs["open"]>[0]) =>
			pick.kind === "part"
				? openPart(pick.part, undefined, undefined, into)
				: open({ kind: "thing", thing: pick.thing, piece: [] }, undefined, into),
		make: add.makes ? () => setAdding({ into }) : undefined,
	});
	// An empty dashboard is nothing to look at without the chat.
	const tree = cramped ? zoomPane(panel.tree, focused) : empty ? zoomPane(panel.tree, null) : panel.tree;
	const groupEnd = (group: PaneGroupId) => {
		const holdsDashboard = groupOf(panel.tree, DASHBOARD)?.paneGroup === group;
		if (!holdsDashboard)
			return (
				<>
					<AddTab {...addTo(group)} />
					{cramped ? (
						<Button
							data-dashboards-switch="dashboard"
							density="compact"
							hierarchy="tertiary"
							iconStart={<ArrowBackIcon />}
							onClick={() => show(DASHBOARD)}
						>
							{t("kindTitle")}
						</Button>
					) : null}
				</>
			);
		return (
			<>
				{group === groupOf(panel.tree, CHAT)?.paneGroup ? <AddTab {...addTo(group)} /> : null}
				{controls}
				{cramped ? (
					<Button
						data-dashboards-switch="chat"
						density="compact"
						hierarchy="tertiary"
						iconStart={<ChatBubbleIcon />}
						onClick={() => show(CHAT)}
					>
						{t("chat")}
					</Button>
				) : empty ? null : (
					<IconButton
						aria-label={t(alone ? "showPanel" : "hidePanel")}
						aria-pressed={!alone}
						data-dashboards-toggle=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							setChosen(alone ? front : DASHBOARD);
							const pane = alone ? null : DASHBOARD;
							setPanel((now) => ({ ...now, tree: applyPaneEdit(now.tree, { kind: "zoom", pane }) }));
						}}
						title={t(alone ? "showPanel" : "hidePanel")}
					>
						<DockToRightIcon className={styles.dockEnd} />
					</IconButton>
				)}
			</>
		);
	};
	return (
		<OpenConversationProvider value={openConversation}>
			<SessionSideProvider value={side}>
				<div
					className={styles.panel}
					data-dashboards-form={phone ? "phone" : cramped ? "one" : alone ? "alone" : "beside"}
					data-dashboards-panel=""
					ref={box}
				>
					{entries.map(({ pane, tab }) => {
						const TabName = tab.kind === "part" ? sides.get(tab.part)?.tabName : undefined;
						return TabName === undefined ? null : (
							<TabName key={pane} onName={(name) => onName(pane, name)} piece={tab.piece} session={session} />
						);
					})}
					{phone ? (
						<PhoneTabs
							panes={panes}
							tabs={{
								...addTo(undefined),
								views: tabsOf(panes, panel, focused),
								shown: focused,
								show,
								close,
								keep: (pane) =>
									setPanel((now) => ({ ...now, tree: applyPaneEdit(now.tree, { kind: "keep", pane }) })),
								area: box,
							}}
						/>
					) : (
						<PaneLayout
							extendIntoTitleBar
							focused={focused}
							groupEnd={groupEnd}
							onChange={(edit) => setPanel((now) => ({ ...now, tree: applyPaneEdit(now.tree, edit) }))}
							onClose={close}
							onFocus={setChosen}
							panes={panes}
							tree={tree}
						/>
					)}
					{main === undefined ? null : <SessionCommands conversation={main} session={session} />}
					<ConversationCommands session={session} />
					{adding === undefined ? null : (
						<AddThing
							onAdded={(added) => {
								setAdding(undefined);
								if (added.kind === "thing")
									open({ kind: "thing", thing: added.thing, piece: [] }, undefined, adding.into);
							}}
							onClose={() => setAdding(undefined)}
							workspace={session}
						/>
					)}
				</div>
			</SessionSideProvider>
		</OpenConversationProvider>
	);
}

/** What the agent opens for the people here (its `open` tool, a terminal) becomes a tab, behind the one shown. */
function useAgentOpens(session: SessionId, side: SessionSide): void {
	const hold = useHeld(ShownThings, { session }, NONE);
	const read = hold.kind === "ready" ? hold.held.can.read : undefined;
	useEvents(read?.shown, ({ value }) => side.open(value.thing, { focus: false }));
	useEvents(read?.shownPart, ({ value }) =>
		side.open({ part: value.part } as SidePartToken<string>, value.value, { focus: false }),
	);
}

/** What + offers: the panes registered for sessions, the session's things not open, and whether they may make one. */
function useAddable(
	session: SessionId,
	sides: ReadonlyMap<string, SidePart>,
	panel: Panel,
	shown: ThingId | undefined,
) {
	const text = useMessageText();
	const listed = useManagedThings(session, HERE);
	const place = useWorkspace(session, MAKES);
	const open = Object.values(panel.tabs);
	const entries = [...sides.values()]
		.filter(
			(side) =>
				side.opens === "menu" &&
				(side.tabs === "each" || !open.some((tab) => tab.kind === "part" && tab.part === side.part)),
		)
		.map(({ part, title, icon }) => ({ part, title: text(title), icon }));
	const things: SessionTabs["things"] =
		listed.kind === "ready"
			? {
					kind: "ready",
					rows: listed.rows.filter(
						({ fixed, kind, thing }) =>
							!fixed &&
							kind !== DashboardKind.name &&
							thing !== shown &&
							!open.some((tab) => tab.kind === "thing" && tab.thing === thing),
					),
				}
			: listed.kind === "failed"
				? listed
				: { kind: "ready", rows: NONE };
	return { entries, things, makes: place.kind === "ready" && place.held.data.makes.length > 0 };
}

/** The open tabs as Pi Roam's phone strip takes them, the dashboard first: the strip keeps its first tab in sight. */
function tabsOf(panes: readonly Pane[], panel: Panel, shown: PaneId): SessionTabs["views"] {
	const order = [DASHBOARD, ...panesOf(panel.tree).filter((pane) => pane !== DASHBOARD)];
	return order.flatMap((id) => {
		const pane = panes.find((each) => each.pane === id);
		if (pane === undefined) return [];
		return [
			{
				pane: id,
				kind: id === CHAT ? "transcript" : (panel.tabs[id]?.kind ?? "thing"),
				title: pane.title,
				icon: pane.icon,
				unseen: pane.unseen === true,
				closable: pane.closable,
				pending: groupOf(panel.tree, id)?.pending === id,
				shown: id === shown,
			},
		];
	});
}

/** A phone's form: Pi Roam's own strip of session tabs over the one shown. */
function PhoneTabs({ panes, tabs }: { readonly panes: readonly Pane[]; readonly tabs: SessionTabs }) {
	return (
		<Tabs.Root className={styles.phone} value={tabs.shown}>
			<SessionStripView tabs={tabs} />
			{panes.map(({ pane, header, content, keepMounted }) =>
				pane === tabs.shown || keepMounted === true || pane === CHAT ? (
					<Tabs.Panel
						className={styles.phonePane}
						data-dashboards-pane={pane}
						hidden={pane !== tabs.shown}
						keepMounted
						key={pane}
						value={pane}
					>
						{header === undefined ? null : <div className={styles.phoneHead}>{header}</div>}
						<PaneShown value={pane === tabs.shown}>{content}</PaneShown>
					</Tabs.Panel>
				) : null,
			)}
		</Tabs.Root>
	);
}

/** The + after the tabs on a wider screen. Pi Roam's own is not offered to plugins. */
function AddTab({ entries, things, open, make }: Pick<SessionTabs, "entries" | "things" | "open" | "make">) {
	const { t } = useMessages(messages);
	const iconOf = useKindIcon();
	const rows = things.kind === "ready" ? things.rows : NONE;
	if (entries.length + rows.length === 0 && make === undefined) return null;
	return (
		<Menu.Root>
			<Menu.Trigger render={<IconButton aria-label={t("addTab")} data-dashboards-add="" hierarchy="tertiary" />}>
				<AddIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup data-dashboards-add-menu="">
						{entries.map(({ part, title, icon: Icon }) => (
							<Menu.Item
								data-dashboards-add-part={part}
								icon={<Icon />}
								key={part}
								onClick={() => open({ kind: "part", part })}
							>
								{title}
							</Menu.Item>
						))}
						{entries.length > 0 && rows.length > 0 ? <Menu.Separator /> : null}
						{rows.map(({ thing, kind, name }) => {
							const Icon = iconOf(kind);
							return (
								<Menu.Item
									data-dashboards-add-thing={name}
									icon={<Icon />}
									key={thing}
									onClick={() => open({ kind: "thing", thing })}
								>
									{name}
								</Menu.Item>
							);
						})}
						{make !== undefined && entries.length + rows.length > 0 ? <Menu.Separator /> : null}
						{make === undefined ? null : (
							<Menu.Item data-dashboards-add-new="" icon={<AddIcon />} onClick={make}>
								{t("newThing")}
							</Menu.Item>
						)}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** A tab's content; once it shows, it counts as seen. */
function TabContent({
	session,
	tab,
	part,
	unseen,
	onSeen,
	onPiece,
}: {
	readonly session: SessionId;
	readonly tab: Tab;
	readonly part: SidePart | undefined;
	readonly unseen: boolean;
	readonly onSeen: () => void;
	readonly onPiece: (piece: readonly string[], how: "push" | "replace") => void;
}) {
	const visible = usePaneShown();
	const seen = useEffectEvent(onSeen);
	useEffect(() => {
		if (visible && unseen) seen();
	}, [visible, unseen]);
	const conversation = useMainConversation(session);
	return (
		<div className={styles.tab} data-dashboards-tab={paneOf(tab)}>
			{tab.kind === "thing" ? (
				<ThingTab onPiece={onPiece} piece={tab.piece} session={session} thing={tab.thing} />
			) : part === undefined || conversation.kind !== "ready" ? null : (
				<part.component conversation={conversation.main} onPiece={onPiece} piece={tab.piece} session={session} />
			)}
		</div>
	);
}

/** A thing seen from where it lives, else (someone let in on this session only) from the session. */
function ThingTab({
	session,
	thing,
	piece,
	onPiece,
}: {
	readonly session: SessionId;
	readonly thing: ThingId;
	readonly piece: readonly string[];
	readonly onPiece: (piece: readonly string[], how: "push" | "replace") => void;
}) {
	const place = useHeld(ThingPlace, { thing }, PLACE);
	if (place.kind === "loading") return null;
	if (place.kind === "failed") return <NotAvailable />;
	const home = place.kind === "ready" && place.held.data.workspace !== "" ? place.held.data.workspace : session;
	return <HostedView onPiece={onPiece} piece={piece} target={{ kind: "thing", workspace: home, thing }} />;
}

/** An element's width as it changes; `undefined` before the first measure. */
function useWidth(box: RefObject<HTMLElement | null>): number | undefined {
	const [width, setWidth] = useState<number>();
	useLayoutEffect(() => {
		const element = box.current;
		if (element === null) return;
		setWidth(element.clientWidth);
		const observer = new ResizeObserver(() => setWidth(element.clientWidth));
		observer.observe(element);
		return () => observer.disconnect();
	}, [box]);
	return width;
}
