// The step that makes a project from Pi's "New" sheets. A project is a session's, so anywhere else the step says where to
// make one instead of making a thing nobody can open.

import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type MakeProps, useMakeState, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../../messages.ts";

const INFO = ["info"] as const;

export function ProjectMake({ workspace, onState }: MakeProps<Record<never, never>>) {
	const { t } = useMessages(messages);
	const place = useWorkspace(workspace, INFO);
	const kind = place.kind === "ready" ? place.held.data.info.kind : undefined;
	useMakeState(onState, () => {
		if (kind === undefined) return { kind: "waiting" };
		return kind === SessionWorkspace.name
			? { kind: "ready", input: {} }
			: { kind: "missing", line: t("makeElsewhere") };
	}, [kind, t]);
	return null;
}
