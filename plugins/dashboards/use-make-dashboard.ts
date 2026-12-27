// Making a dashboard: a session with the model new sessions here start with, the dashboard in it, and the reader's
// mark that lists it.

import { type Context, MyMarks, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useMakeIn, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { DashboardKind, Listed } from "./contract.ts";

const NO_READ = [] as const;

/** Makes a dashboard in `root` and answers where it is; `undefined` until it can. */
export function useMakeDashboard(root: WorkspaceId) {
	const place = useWorkspace(root, NO_READ);
	const make = place.kind === "ready" ? place.held.can.make : undefined;
	const makeIn = useMakeIn();
	const marks = useHeld(MyMarks, {}, NO_READ);
	const nearest = useNearestDefaults(root);
	// As the start screen: the place's own model, else the first one offered, so the agent can answer at once.
	const offered = useSessionModels(root, "new");
	if (make === undefined || marks.kind !== "ready" || nearest.kind === "loading" || offered.kind === "loading")
		return undefined;
	const defaults = nearest.kind === "ready" ? nearest.defaults : undefined;
	const model = defaults?.model ?? (offered.kind === "ready" ? firstOffered(offered.rows) : null);
	const { plain } = marks.held;
	return async (name: string, ctx: Context): Promise<{ readonly workspace: WorkspaceId; readonly thing: ThingId }> => {
		const { workspace } = await make.makeWorkspace({ kind: SessionWorkspace.name, name, input: { model } }, ctx);
		const { thing } = await makeIn(workspace, DashboardKind, { name, input: {} }, ctx);
		await plain.set({ workspace, row: workspace, mark: Listed.name, value: true }, ctx);
		return { workspace, thing };
	};
}
