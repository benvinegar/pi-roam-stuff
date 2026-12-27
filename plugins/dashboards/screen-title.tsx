// A dashboard's title in the window's bar on a phone or beside a collapsed sidebar: its session's name and status, as
// the sidebar's row has them, instead of the dashboard thing's own.

import { sessionOf } from "@earendil-works/pi-roam/v1";
import { useLocate } from "@earendil-works/pi-roam/v1/web";
import type { CodingScreenTitleProps } from "@earendil-works/pi-roam/v1/web/coding";
import { DashboardKind } from "./contract.ts";

export function ScreenTitle({ shows, BuiltIn }: CodingScreenTitleProps) {
	const target = shows.kind === "focus" && shows.target.kind === "thing" ? shows.target : undefined;
	const located = useLocate(target);
	const dashboard =
		target !== undefined &&
		located.kind === "ready" &&
		located.placement === "here" &&
		located.row.kind === DashboardKind.name;
	return <BuiltIn shows={dashboard ? { kind: "session", session: sessionOf(target.workspace) } : shows} />;
}
