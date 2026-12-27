// The plugin on the page: the Dashboards section of the coding app's sidebar, the dashboard's view the app's main area
// hosts, and its title where the sidebar is out of view.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { AppsIcon, Components, componentOf, thingPage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections, CodingScreenTitle } from "@earendil-works/pi-roam/v1/web/coding";
import { DashboardKind, DashboardView } from "./contract.ts";
import { DashboardScreen } from "./dashboard-view.tsx";
import { messages } from "./messages.ts";
import { dashboardsPlugin } from "./plugin.ts";
import { DashboardsSection } from "./rail.tsx";
import { ScreenTitle } from "./screen-title.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, DashboardKind, {
		title: messages.message("kindTitle"),
		icon: AppsIcon,
		configuration: true,
		views: [
			{
				id: DashboardView,
				title: messages.message("kindTitle"),
				area: "main",
				component: DashboardScreen,
				read: ["chosen"],
			},
		],
	});
	// Below Pinned (10), above the projects plugin's section (20) and the tree (50).
	self.contribute(CodingRailSections, [
		{ slot: "body", part: dashboardsPlugin.id("dashboards"), order: 15, component: DashboardsSection },
	]);
	self.contribute(Components, [componentOf(CodingScreenTitle, ScreenTitle, { replaces: true })]);
	self.contribute(Translations, messages.translations);
});
