// What a dashboard shows: what was chosen for it, else the first artifact made in its session, so an agent that forgets
// to put it there leaves no empty dashboard. And whether the reader can have it now.

import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { locatedThing, useLocate, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { type Artifact, Artifacts } from "./contract.ts";

export type Shown =
	| { readonly kind: "loading" }
	| { readonly kind: "empty" }
	| { readonly kind: "gone" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "ready"; readonly workspace: WorkspaceId; readonly thing: ThingId };

export function useShown(session: WorkspaceId, chosen: Artifact | null): Shown {
	const made = useSelection(Artifacts, { workspace: session });
	const first = made.kind === "ready" ? made.rows.at(-1) : undefined;
	const workspace = chosen?.workspace ?? first?.parent;
	const thing = chosen?.thing ?? (first?.row as ThingId | undefined);
	const target = useMemo(
		() =>
			workspace === undefined || thing === undefined ? undefined : ({ kind: "thing", workspace, thing } as const),
		[workspace, thing],
	);
	const at = useLocate(target);
	if (target === undefined) {
		if (made.kind === "loading") return made;
		return made.kind === "failed" ? { kind: "failed", error: made.error } : { kind: "empty" };
	}
	if (at.kind === "loading") return at;
	if (at.kind === "failed") return { kind: "failed", error: at.error };
	if (at.kind === "unavailable") return { kind: "gone" };
	const row = locatedThing(at);
	if (row?.letIn !== true || row.hidden) return { kind: "gone" };
	return { kind: "ready", workspace: target.workspace, thing: target.thing };
}
