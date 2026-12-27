// A dashboard on its session's worker: while the session holds one, its agents are told what the person looks at, and
// get the tool that puts an artifact there.

import {
	agentTool,
	contribute,
	defineFacet,
	forbidden,
	Locate,
	NOT_ASKED,
	obj,
	ThingId,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type DashboardId, DashboardKind } from "./contract.ts";
import { dashboardsPlugin } from "./plugin.ts";
import { dashboardPrompt, type ToolNames } from "./prompt.ts";

const NAMES: ToolNames = {
	show: agentTool(DashboardKind.name, "show"),
	makeWidget: agentTool(WidgetKind.name, "make"),
	makeDocument: agentTool(DocumentKind.name, "make"),
	makeBoard: agentTool(BoardKind.name, "make"),
	configure: agentTool(SessionWorkspace.name, "configure"),
};

const KINDS: ReadonlySet<string> = new Set([WidgetKind.name, DocumentKind.name, BoardKind.name]);

export default defineFacet((host) => {
	contribute(host, dashboardsPlugin.id("dashboard-part"), (self) => {
		thingHarness(self, DashboardKind, (things, { here }) => {
			const dashboard = things.at(-1);
			if (dashboard === undefined) return {};
			const read = withTicks(dashboard.ref, "read");
			return {
				description: "This session's dashboard: which artifact the person sees on it.",
				tools: [showTool(dashboard.thing, () => here.info.value.workspace)],
				prompt: [
					{
						key: "dashboard",
						render: () => {
							const { name, workspace } = here.info.value;
							return dashboardPrompt(name, read?.chosen.value ?? null, workspace, NAMES);
						},
					},
				],
			};
		});
	});
});

/** Puts an artifact of the session on the dashboard. */
function showTool(dashboard: DashboardId, session: () => WorkspaceId) {
	return defineTool({
		name: NAMES.show,
		description:
			"Shows an artifact of this session (a widget, a document or a board, by its id) on the dashboard, large, in " +
			"place of the one before, which stays in the session. New versions of the one shown appear by themselves.",
		parameters: obj({ artifact: ThingId }),
		structuredOutputSchema: obj({}),
		execute: async ({ artifact: thing }, _api, context) => {
			await chord(async (ctx) => {
				const workspace = session();
				const { located } = await ctx.get(Locate, { ...NOT_ASKED, workspace, thing });
				const at = located.value;
				if (at.kind !== "ready" || at.placement !== "here" || !KINDS.has(at.row.kind))
					throw forbidden(`dashboards: there is no widget, document or board ${thing} in this session`);
				const artifact = { workspace, thing, name: at.row.name.slice(0, 200) };
				await (await getThingWith(DashboardKind, dashboard, "write", ctx)).show({ artifact }, ctx);
			}, context);
			return answered({});
		},
	});
}
