// The dashboard kind (`benv.dashboards.dashboard`): one lives in a session and makes that session a dashboard. It keeps
// only which artifact shows; the artifact, the agent and the conversation are Pi Roam's own.
// Data only: every facet imports it.

import {
	bool,
	editor,
	type IdOf,
	marked,
	method,
	nul,
	obj,
	participant,
	type Static,
	str,
	ThingId,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { dashboardsPlugin } from "./plugin.ts";

/** An artifact: where it lives, and its name when it was chosen. */
export const Artifact = obj({ workspace: WorkspaceId, thing: ThingId, name: str({ max: 200 }) });
export type Artifact = Static<typeof Artifact>;

/** What a dashboard was told to show; `null`: nothing yet. */
export const Chosen = union([Artifact, nul()]);

/** A dashboard. */
export const DashboardKind = dashboardsPlugin.thing("dashboard", {
	version: 1,
	make: { atLeast: editor },
	state: { chosen: Chosen },
	methods: {
		/** Shows an artifact in place of the one before, which stays where it lives. */
		show: method(obj({ artifact: Artifact })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["chosen"], atLeast: viewer },
		write: { label: messages.message("tickShow"), for: "agents", gives: ["read", "show"], atLeast: participant },
		edit: { label: messages.message("tickShow"), for: "people", gives: ["read", "show"], atLeast: editor },
	},
});

/** A dashboard's id. */
export type DashboardId = IdOf<typeof DashboardKind>;

/** The dashboard kind's one view: the artifact with the conversation beside it. */
export const DashboardView = dashboardsPlugin.view("dashboard");

/** Whether a person lists a session under Dashboards in their sidebar. */
export const Listed = dashboardsPlugin.mark("listed", bool(), false);

/** The sessions a person lists as dashboards. By name, so that they keep their places. */
export const DashboardSessions = dashboardsPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: marked(Listed, true),
	sort: [{ by: "name", dir: "asc" }],
});

/** The dashboards in those sessions: what a row of the sidebar opens. */
export const Dashboards = dashboardsPlugin.selection("dashboards", {
	kinds: [DashboardKind],
	depth: "everything",
	sort: [{ by: "madeAt", dir: "desc" }],
});

/** What a dashboard can show, from a place down, the newest first. */
export const Artifacts = dashboardsPlugin.selection("artifacts", {
	kinds: [WidgetKind, DocumentKind, BoardKind],
	depth: "everything",
	sort: [{ by: "madeAt", dir: "desc" }],
});
