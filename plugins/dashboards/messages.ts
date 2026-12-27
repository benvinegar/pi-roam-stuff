// The plugin's texts people read.

import { dashboardsPlugin } from "./plugin.ts";

export const messages = dashboardsPlugin.messages({
	en: {
		kindTitle: "Dashboard",
		tickRead: "Read",
		tickShow: "Choose what it shows",
		dashboards: "Dashboards",
		newDashboard: "New dashboard",
		more: "Show more",
		empty: "What do you want to see here?",
		emptyText: "Describe it to Pi in the chat. Pi makes it, shows it here, and changes it whenever you ask.",
		gone: "This isn’t here any more",
		goneText: "It was deleted or moved, or you can’t see it. Ask Pi for a new one, or pick another.",
		pick: "Show something you already have",
		pickTitle: "Show on this dashboard",
		search: "Search",
		nothingToPick: "No widgets, documents or boards yet.",
		noMatch: "Nothing matches your search.",
		change: "Show something else",
		openSession: "Open as a session",
		showPanel: "Show the panel",
		hidePanel: "Hide the panel",
		chat: "Chat",
		addTab: "Add a tab",
		newThing: "New…",
		loading: "Loading…",
	},
});
