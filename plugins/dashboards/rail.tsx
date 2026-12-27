// The Dashboards section of the coding app's sidebar: the sessions the reader lists as dashboards, each the sidebar's
// own row (its menu with Rename and Archive, its status), opening the dashboard instead of the session; and + for a new
// one.

import { Button, IconButton, SideNavigation, Text } from "@earendil-works/elanor-react";
import type { SelectionRow, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	ErrorLine,
	useAction,
	useLinks,
	useMessages,
	useSelection,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type RailModel, type RailRow, RailRowView } from "@earendil-works/pi-roam/v1/web/coding";
import { memo, useId, useLayoutEffect, useMemo } from "react";
import { DashboardKind, DashboardSessions, Dashboards } from "./contract.ts";
import styles from "./dashboards.module.css";
import { messages } from "./messages.ts";
import { useMakeDashboard } from "./use-make-dashboard.ts";

type Row = SelectionRow<WorkspaceId>;

const MAKES = ["makes"] as const;

/** The section; nothing where the reader has no dashboards and may make none. */
export function DashboardsSection({ root, model }: { readonly root: WorkspaceId; readonly model: RailModel }) {
	const { t } = useMessages(messages);
	const label = useId();
	const sessions = useSelection(DashboardSessions, { workspace: root });
	const dashboards = useSelection(Dashboards, { workspace: root });
	const place = useWorkspace(root, MAKES);
	const more = useAction();
	const make = useAction();
	const makeDashboard = useMakeDashboard(root);
	const links = useLinks();
	const makes = place.kind === "ready" && place.held.data.makes.includes(SessionWorkspace.name);
	if (sessions.kind === "loading" || sessions.kind === "unavailable") return null;
	if (sessions.kind === "ready" && sessions.rows.length === 0 && !makes) return null;
	const inSession = new Map(
		dashboards.kind === "ready" ? dashboards.rows.map(({ parent, row }) => [parent, row as ThingId]) : [],
	);
	const add = async () => {
		if (makeDashboard === undefined) return;
		const made = await make.run((ctx) => makeDashboard(t("newDashboard"), ctx));
		if (made.kind === "done") links.open({ kind: "thing", ...made.value });
	};
	return (
		<SideNavigation.Root aria-labelledby={label} data-dashboards-section="">
			{sessions.kind === "ready" ? <HiddenInTree rows={sessions.rows} /> : null}
			<SideNavigation.Group aria-labelledby={label} role="group">
				<div className={styles.sectionHead}>
					<Text className={styles.sectionLabel} id={label} render={<span />}>
						{t("dashboards")}
					</Text>
					{makes ? (
						<IconButton
							aria-label={t("newDashboard")}
							data-dashboards-new=""
							density="compact"
							disabled={makeDashboard === undefined || make.pending}
							hierarchy="tertiary"
							onClick={() => void add()}
						>
							<AddIcon />
						</IconButton>
					) : null}
				</div>
				<ErrorLine text={make.error} />
				{sessions.kind === "failed" ? (
					<ErrorLine text={sessions.error} />
				) : (
					<SideNavigation.List className={styles.rows}>
						{sessions.rows.map((row) => (
							<DashboardRow key={row.row} model={model} row={row} thing={inSession.get(row.row)} />
						))}
					</SideNavigation.List>
				)}
				{sessions.kind === "ready" && sessions.moreAfter ? (
					<Button
						hierarchy="tertiary"
						onClick={() => void more.run((ctx) => sessions.more(ctx))}
						pending={more.pending}
					>
						{t("more")}
					</Button>
				) : null}
				<ErrorLine text={more.error} />
			</SideNavigation.Group>
		</SideNavigation.Root>
	);
}

/** One dashboard: the sidebar's row of its session, its link to the dashboard once that is known. */
const DashboardRow = memo(function DashboardRow({
	row,
	thing,
	model,
}: {
	readonly row: Row;
	readonly thing: ThingId | undefined;
	readonly model: RailModel;
}) {
	const railRow = useMemo<RailRow>(
		() => ({
			kind: "workspace",
			workspace: row.row,
			workspaceKind: row.kind,
			name: row.name,
			path: [row.parent, row.row],
			presence: {
				kind: "present",
				touchedAt: row.touchedAt,
				attention: row.attention,
				summary: row.summary,
				marks: row.marks,
			},
			access: undefined,
		}),
		[row],
	);
	const dashboard = useMemo<RailRow | undefined>(
		() =>
			thing === undefined
				? undefined
				: {
						kind: "thing",
						workspace: row.row,
						thing,
						thingKind: DashboardKind.name,
						name: row.name,
						from: null,
						letIn: true,
						shares: false,
						places: false,
						fixed: false,
						kept: false,
						hidden: false,
						path: [row.parent, row.row],
					},
		[row, thing],
	);
	// Shown as the dashboard, or as the session behind it.
	const asSession = model.state.useSelected(railRow);
	const selected = model.state.useSelected(dashboard ?? railRow) || asSession;
	const own = useMemo<RailModel>(
		() => ({
			...model,
			// No fold: what is in the session stays behind the dashboard, also while the sidebar shows things.
			look: (each) => ({ ...model.look(each), lead: "none" }),
			linkOf: () => model.linkOf(dashboard ?? railRow),
			state: { ...model.state, useSelected: () => selected },
		}),
		[model, dashboard, railRow, selected],
	);
	return (
		<SideNavigation.Item data-dashboards-row={row.row}>
			<RailRowView model={own} row={railRow} />
		</SideNavigation.Item>
	);
});

/**
 * Leaves the dashboards listed here out of the tree below, as the sidebar does with its pinned sessions. The sidebar
 * offers plugins no way to say so, so this hides those rows by the ids it marks them with; if a later Pi Roam changes
 * the marks, a dashboard shows in both places and nothing else breaks.
 */
function HiddenInTree({ rows }: { readonly rows: readonly Row[] }) {
	const css = rows.map(({ row }) => `[data-coding-places] [data-coding-item="${CSS.escape(row)}"]`).join(",");
	useLayoutEffect(() => {
		if (css === "") return;
		// The page's content policy takes no style element.
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`${css}{display:none}`);
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((each) => each !== sheet);
		};
	}, [css]);
	return null;
}
