// The plugin's page tokens: the threads panel of a session's area, so other code can open it.

import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin } from "@earendil-works/pi-roam/v1/web";

/** What the panel shows: the list (none), the project's context or settings, or one thread. */
export type ThreadsSpot =
	| { readonly kind: "context" }
	| { readonly kind: "settings" }
	| { readonly kind: "thread"; readonly conversation: ConversationKey }
	| undefined;

export const projectsWeb = plugin("benv.projects");

/** The threads panel, beside the orchestrator's conversation. */
export const ThreadsPane = projectsWeb.sidePart<ThreadsSpot>("threads");
