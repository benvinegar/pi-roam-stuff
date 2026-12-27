// The conversation with a dashboard's agent, the first tab beside its artifact: the transcript, the subagents and the composer Pi
// Roam's own session view has.

import { Skeleton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { AgentConversation, SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, NotAvailable, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { SubagentsBar } from "@earendil-works/pi-roam/v1/web/subagents";
import {
	AttachDrop,
	type Quote,
	SessionComposer,
	type SessionComposerHandle,
	Transcript,
	TranscriptDock,
	useMarkRead,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useEffect, useRef } from "react";
import styles from "./dashboards.module.css";

const NO_READ = [] as const;

/** `focus`: put the cursor in the composer once it is there. */
export function Chat({ session, focus }: { readonly session: SessionId; readonly focus: boolean }) {
	const conversation = useMainConversation(session);
	const main = conversation.kind === "ready" ? conversation.main : undefined;
	const feed = useHeld(AgentConversation, main === undefined ? undefined : { session, conversation: main }, NO_READ);
	const writes = feed.kind === "ready" && feed.held.can.send !== undefined;
	// Showing the conversation is being in the session, and reading it.
	useHeld(SessionPresence, { session }, NO_READ);
	const { onShown, error } = useMarkRead(session);
	const box = useRef<HTMLDivElement>(null);
	const composer = useRef<SessionComposerHandle>(null);
	const quote = useCallback((quoted: Quote) => composer.current?.quote(quoted), []);
	const pickModel = useCallback(() => composer.current?.pickModel(), []);
	const starts = useRef(focus);
	useEffect(() => {
		if (!writes || !starts.current) return;
		starts.current = false;
		box.current?.querySelector<HTMLElement>('[data-composer] [contenteditable="true"]')?.focus();
	}, [writes]);
	if (conversation.kind === "failed") return <ErrorLine text={conversation.error} />;
	if (conversation.kind === "unavailable") return <NotAvailable />;
	if (main === undefined) return <Skeleton />;
	return (
		<AttachDrop to={composer}>
			<div className={styles.conversation} ref={box}>
				<ErrorLine text={error} />
				<Transcript
					conversation={main}
					onPickModel={writes ? pickModel : undefined}
					onQuote={writes ? quote : undefined}
					onShown={onShown}
					session={session}
				/>
				<TranscriptDock>
					<SubagentsBar session={session} />
					{writes ? <SessionComposer conversation={main} key={main} ref={composer} session={session} /> : null}
				</TranscriptDock>
			</div>
		</AttachDrop>
	);
}
