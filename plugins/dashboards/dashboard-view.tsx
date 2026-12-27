// A dashboard: its artifact large, the conversation with its agent beside it. Where there is no room for both, one shows
// at a time, but an empty dashboard keeps its invitation above the conversation. Opened as a tab of its own session it
// is the artifact alone, as the conversation shows there already.

import { Button, IconButton, Text } from "@earendil-works/elanor-react";
import { bool, sessionOf } from "@earendil-works/pi-roam/v1";
import {
	ArrowBackIcon,
	ChatBubbleIcon,
	DockToRightIcon,
	ErrorLine,
	ForumIcon,
	HostedView,
	plugin,
	ShapesIcon,
	type ThingViewProps,
	useAction,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Chat } from "./chat.tsx";
import type { DashboardKind } from "./contract.ts";
import styles from "./dashboards.module.css";
import { messages } from "./messages.ts";
import { PickArtifact } from "./pick-artifact.tsx";
import { type Shown, useShown } from "./use-shown.ts";

const dashboardsWeb = plugin("benv.dashboards");

/** Whether the conversation shows beside a dashboard's artifact, per dashboard, person and device. */
const ChatBeside = dashboardsWeb.pageSlot<boolean>("chat-beside", {
	initial: true,
	stored: { version: 1, schema: bool() },
});

/** The least width that holds the artifact and the conversation side by side. */
const BOTH_FIT = 640;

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
	const box = useRef<HTMLDivElement>(null);
	const width = useWidth(box);
	const [beside, setBeside] = usePageSlot(ChatBeside, thing);
	const [over, setOver] = useState(false);
	const sheet = useSheet();
	const action = useAction(held);
	const links = useLinks();
	const edit = held.can.edit;
	const pick = edit === undefined ? undefined : () => sheet.open(PICK);
	const fits = width === undefined || width >= BOTH_FIT;
	const empty = shown.kind === "empty" || shown.kind === "gone";
	const chat = inSession ? false : empty || (fits ? beside : over);
	const artifact = fits || empty || !chat;
	return (
		<div
			className={styles.dashboard}
			data-dashboards-dashboard={shown.kind}
			data-form={fits ? "beside" : empty ? "stacked" : "one"}
			ref={box}
		>
			{inSession ? null : (
				<div className={styles.bar}>
					<h2 className={styles.name}>{named.kind === "ready" ? named.held.data.info.name : null}</h2>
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
					{empty ? null : fits ? (
						<IconButton
							aria-label={t(beside ? "hideChat" : "showChat")}
							aria-pressed={beside}
							data-dashboards-toggle=""
							density="compact"
							hierarchy="tertiary"
							onClick={() => setBeside(!beside)}
							title={t(beside ? "hideChat" : "showChat")}
						>
							<DockToRightIcon className={styles.dockEnd} />
						</IconButton>
					) : (
						<Button
							data-dashboards-toggle=""
							hierarchy="secondary"
							iconStart={over ? <ArrowBackIcon /> : <ChatBubbleIcon />}
							onClick={() => setOver(!over)}
						>
							{t(over ? "kindTitle" : "chat")}
						</Button>
					)}
				</div>
			)}
			<ErrorLine text={action.error} />
			<div className={styles.panes}>
				{/* Hidden, not taken down, while the conversation covers it: a widget's state lives in its frame. */}
				<div className={styles.artifact} data-dashboards-artifact="" hidden={!artifact}>
					<Main onPick={pick} shown={shown} />
				</div>
				{chat ? (
					<section aria-label={t("chatWith")} className={styles.chat} data-dashboards-chat="">
						<Chat focus={shown.kind === "empty" && fits} key={session} session={session} />
					</section>
				) : null}
			</div>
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

/** An element's width as it changes; `undefined` before the first measure. */
function useWidth(box: RefObject<HTMLElement | null>): number | undefined {
	const [width, setWidth] = useState<number>();
	useLayoutEffect(() => {
		const element = box.current;
		if (element === null) return;
		setWidth(element.clientWidth);
		const observer = new ResizeObserver(() => setWidth(element.clientWidth));
		observer.observe(element);
		return () => observer.disconnect();
	}, [box]);
	return width;
}
