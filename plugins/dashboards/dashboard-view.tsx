// A dashboard: its artifact large, and beside it a panel of tabs, the chat with its agent the first (`panel.tsx`).
// Opened as a tab of its own session it is the artifact alone, as the conversation shows there already.

import { Button, IconButton, Text } from "@earendil-works/elanor-react";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	ForumIcon,
	HostedView,
	ShapesIcon,
	type ThingViewProps,
	useAction,
	useLinks,
	useMessages,
	useNarrowViewport,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import { Chat } from "./chat.tsx";
import type { DashboardKind } from "./contract.ts";
import styles from "./dashboards.module.css";
import { messages } from "./messages.ts";
import { DashboardPanel } from "./panel.tsx";
import { PickArtifact } from "./pick-artifact.tsx";
import { type Shown, useShown } from "./use-shown.ts";

const PICK = "pick-artifact";
const INFO = ["info"] as const;

export function DashboardScreen({ workspace, thing, held }: ThingViewProps<typeof DashboardKind, readonly ["chosen"]>) {
	const { t } = useMessages(messages);
	const session = sessionOf(workspace);
	const shown = useShown(workspace, held.data.chosen);
	const inSession = useSessionSide() !== undefined;
	// The window's bar names the dashboard there (`screen-title.tsx`).
	const phone = useNarrowViewport();
	const named = useWorkspace(phone || inSession ? undefined : workspace, INFO);
	const sheet = useSheet();
	const action = useAction(held);
	const links = useLinks();
	const edit = held.can.edit;
	const pick = edit === undefined ? undefined : () => sheet.open(PICK);
	const empty = shown.kind === "empty" || shown.kind === "gone";
	const main = (
		<div className={styles.artifact} data-dashboards-artifact="">
			<ErrorLine text={action.error} />
			<Main onPick={pick} shown={shown} />
		</div>
	);
	return (
		<div className={styles.dashboard} data-dashboards-dashboard={shown.kind}>
			{inSession ? (
				main
			) : (
				<DashboardPanel
					chat={
						<div className={styles.chat} data-dashboards-chat="">
							<Chat focus={shown.kind === "empty" && !phone} key={session} session={session} />
						</div>
					}
					content={main}
					controls={
						<>
							{empty || pick === undefined ? null : (
								<IconButton
									aria-label={t("change")}
									data-dashboards-change=""
									density="compact"
									hierarchy="tertiary"
									onClick={pick}
									title={t("change")}
								>
									<ShapesIcon />
								</IconButton>
							)}
							<IconButton
								aria-label={t("openSession")}
								data-dashboards-session=""
								density="compact"
								hierarchy="tertiary"
								onClick={() => links.open({ kind: "workspace", workspace })}
								title={t("openSession")}
							>
								<ForumIcon />
							</IconButton>
						</>
					}
					dashboard={thing}
					invitation={empty ? <Invitation gone={shown.kind === "gone"} onPick={pick} /> : undefined}
					session={session}
					shown={shown.kind === "ready" ? shown.thing : undefined}
					title={named.kind === "ready" ? named.held.data.info.name : t("kindTitle")}
				/>
			)}
			{sheet.isOpen(PICK) && edit !== undefined ? (
				<PickArtifact
					chosen={shown.kind === "ready" ? shown.thing : undefined}
					onClose={sheet.close}
					onPick={(artifact) => {
						sheet.close();
						void action.run((ctx) => edit.show({ artifact }, ctx));
					}}
				/>
			) : null}
		</div>
	);
}

function Main({ shown, onPick }: { readonly shown: Shown; readonly onPick: (() => void) | undefined }) {
	switch (shown.kind) {
		case "loading":
			return null;
		case "failed":
			return <ErrorLine text={shown.error} />;
		case "empty":
		case "gone":
			return <Invitation gone={shown.kind === "gone"} onPick={onPick} />;
		case "ready":
			return <Artifact key={shown.thing} shown={shown} />;
	}
}

/** The artifact's own view, with everything it can do. */
function Artifact({ shown: { workspace, thing } }: { readonly shown: Extract<Shown, { readonly kind: "ready" }> }) {
	const [piece, setPiece] = useState<readonly string[]>([]);
	return <HostedView onPiece={setPiece} piece={piece} target={{ kind: "thing", workspace, thing }} />;
}

/** What stands in the artifact's place while there is none. */
function Invitation({ gone, onPick }: { readonly gone: boolean; readonly onPick: (() => void) | undefined }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.invitation} data-dashboards-invitation="">
			<h3 className={styles.invitationTitle}>{t(gone ? "gone" : "empty")}</h3>
			<Text className={styles.quiet}>{t(gone ? "goneText" : "emptyText")}</Text>
			{onPick === undefined ? null : (
				<Button data-dashboards-pick="" hierarchy="secondary" onClick={onPick}>
					{t("pick")}
				</Button>
			)}
		</div>
	);
}
