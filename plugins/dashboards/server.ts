// The dashboard kind on the server: which artifact shows, a value the base stores and retires with the dashboard; the
// "listed" mark and the Selections the page shows.
// roam-test: keeps no state

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveMarks, serveSelections, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Artifacts, Chosen, DashboardKind, DashboardSessions, Dashboards, Listed } from "./contract.ts";
import { dashboardsPlugin } from "./plugin.ts";

const StoredChosen = dashboardsPlugin.thingValue(DashboardKind, "chosen", {
	version: 1,
	schema: Chosen,
	empty: null,
});

export default defineFacet((host) => {
	serveMarks(host, [Listed]);
	serveSelections(host, [DashboardSessions, Dashboards, Artifacts]);
	thingServer(host, DashboardKind, {
		values: [StoredChosen],
		implement: ({ thing, self }) => {
			const chosen = StoredChosen.at(self, thing);
			return {
				chosen: () => chosen.value,
				show: async ({ artifact }, ctx) => {
					await chosen.update(() => artifact, ctx);
					return null;
				},
			};
		},
	});
});
