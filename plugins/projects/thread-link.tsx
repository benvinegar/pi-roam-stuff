// A thread's name in the conversation: a press opens the thread in the Project panel, and pointing at it or reaching it
// with the keyboard shows how the thread stands. A finger can't point: its tap shows that first, with a button to open.
//
// The card is Elanor's popover without a focus of its own, opened and closed here: it must open on the keyboard's focus
// too, and never take the focus or the keys from the composer.

import { Button, Popover } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { ThreadsPane } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { ThreadCard } from "./thread-card.tsx";
import styles from "./thread-lines.module.css";

/** How long the pointer rests on a name before its card opens, and is away from both before it closes. */
const OPEN_MS = 250;
const CLOSE_MS = 200;

/** How long a new card lets the pointer through: filling, it lies over the name for a moment before it finds its place. */
const SETTLE_MS = 500;

export function ThreadLink({
	session,
	conversation,
	label,
	className,
	children,
}: {
	readonly session: SessionId;
	/** None: not known (yet), so there is nothing to show or open. */
	readonly conversation: ConversationKey | undefined;
	/** Its whole name for a screen reader. */
	readonly label: string;
	readonly className: string | undefined;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const card = useId();
	const trigger = useRef<HTMLButtonElement>(null);
	const [shown, setShown] = useState<"no" | "pointed" | "tapped">("no");
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const soon = useCallback((to: "no" | "pointed", after: number) => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setShown((now) => (now === "tapped" ? now : to)), after);
	}, []);
	const now = (to: "no" | "pointed" | "tapped") => {
		clearTimeout(timer.current);
		setShown(to);
	};
	useEffect(() => () => clearTimeout(timer.current), []);
	const [settled, setSettled] = useState(false);
	const isShown = shown !== "no";
	useEffect(() => {
		if (!isShown) return;
		const settling = setTimeout(() => setSettled(true), SETTLE_MS);
		return () => {
			clearTimeout(settling);
			setSettled(false);
		};
	}, [isShown]);
	if (conversation === undefined) return <span className={className}>{children}</span>;
	const open = () => {
		now("no");
		side?.open(ThreadsPane, { kind: "thread", conversation });
	};
	const isMouse = (event: { readonly pointerType: string }) => event.pointerType !== "touch";
	return (
		<Popover.Root
			modal={false}
			onOpenChange={(next, details) => {
				// A press on the name is the name's own.
				const { target } = details.event;
				if (
					!next &&
					!(target instanceof Node && trigger.current?.contains(target) && details.reason !== "escape-key")
				)
					now("no");
			}}
			open={isShown}
		>
			<button
				aria-describedby={isShown ? card : undefined}
				aria-label={label}
				className={className}
				data-projects-thread-link={conversation}
				onBlur={() => shown === "pointed" && now("no")}
				onClick={(event) => {
					if (isTap(event)) now(shown === "tapped" ? "no" : "tapped");
					else open();
				}}
				onFocus={(event) => event.currentTarget.matches(":focus-visible") && now("pointed")}
				onPointerEnter={(event) => isMouse(event) && soon("pointed", OPEN_MS)}
				onPointerLeave={(event) => isMouse(event) && soon("no", CLOSE_MS)}
				ref={trigger}
				type="button"
			>
				{children}
			</button>
			<Popover.Portal>
				<Popover.Positioner
					align="start"
					anchor={trigger}
					className={settled || shown === "tapped" ? undefined : styles.settling}
					collisionPadding={12}
					side="top"
					sideOffset={6}
				>
					<Popover.Popup
						className={styles.card}
						data-projects-thread-card={conversation}
						id={card}
						finalFocus={false}
						initialFocus={false}
						onPointerEnter={(event) => isMouse(event) && soon("pointed", 0)}
						onPointerLeave={(event) => isMouse(event) && soon("no", CLOSE_MS)}
					>
						<ThreadCard conversation={conversation} session={session} />
						{shown === "tapped" && side !== undefined ? (
							<Button data-projects-open-thread="" density="compact" hierarchy="secondary" onClick={open}>
								{t("openThread")}
							</Button>
						) : null}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** Whether a press came without a way to point first: a finger's, or any on a screen without a pointer but a key's. */
function isTap({ nativeEvent, detail }: MouseEvent): boolean {
	const byFinger = (nativeEvent as PointerEvent).pointerType === "touch";
	return byFinger || (detail > 0 && !window.matchMedia("(hover: hover)").matches);
}
