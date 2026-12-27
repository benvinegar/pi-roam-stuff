// The threads panel of a project's session: what it published and its threads by what they need, one thread's
// conversation with its composer in the same place, or the project's context. The threads are the session's subagents,
// read from its agent thing on the server: showing the list never wakes the session's worker.

import { Button, IconButton, Text } from "@earendil-works/elanor-react";
import { checkValue, type SessionId } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ArrowBackIcon,
	ErrorLine,
	NotAvailable,
	type RouteShape,
	SearchField,
	SettingsIcon,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { FilePane } from "@earendil-works/pi-roam/v1/web/files";
import { type SessionAgent, useConversationLocation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	type Quote,
	SessionComposer,
	type SessionComposerHandle,
	type SidePartProps,
	Transcript,
	TranscriptDock,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useMemo, useRef, useState } from "react";
import { Artifacts } from "./artifacts.tsx";
import { ContextView } from "./context-view.tsx";
import type { ThreadsSpot } from "./contract.web.ts";
import { Heading } from "./heading.tsx";
import { pictureUrl, useMachineFiles } from "./machine-files.tsx";
import { messages } from "./messages.ts";
import { NoThreads } from "./no-threads.tsx";
import { NotProject } from "./not-project.tsx";
import { useProject } from "./project-hold.ts";
import styles from "./projects.module.css";
import { usePullRefresh } from "./pull-refresh.ts";
import { useIsNew, useSee } from "./seen.ts";
import { SettingsView } from "./settings-view.tsx";
import { ThreadRow } from "./thread-row.tsx";
import { GROUPS, type Group, threadGroups } from "./threads.ts";
import { useWaiting, type Waiting } from "./waiting.ts";

/** The panel's piece of the address: none, `context`, `settings`, or `thread/<conversation>`, checked. */
export const threadsRoute: RouteShape<ThreadsSpot> = {
	parse: ([first, key, ...inner]) => {
		if (first === undefined) return { value: undefined, inner: [] };
		if ((first === "context" || first === "settings") && key === undefined)
			return { value: { kind: first }, inner: [] };
		if (first !== "thread" || key === undefined || checkValue(ConversationKey, key) !== undefined) return undefined;
		return { value: { kind: "thread", conversation: key as ConversationKey }, inner };
	},
	format: (spot) => (spot === undefined ? [] : spot.kind !== "thread" ? [spot.kind] : ["thread", spot.conversation]),
};

const AGENT_READ = ["subagents", "archivedSubagents"] as const;
const READ = ["notes", "outputs", "pulls"] as const;
const NOTHING = { notes: {}, outputs: {}, pulls: {} };
const NO_QUESTIONS: ReadonlyMap<string, string> = new Map();
const NO_READ = [] as const;

export function ThreadsPaneView({ session, route }: SidePartProps<ThreadsSpot>) {
	const agent = useSessionAgent(session, AGENT_READ);
	switch (agent.kind) {
		case "loading":
			return null;
		case "unavailable":
			return <NotAvailable />;
		case "failed":
			return <ErrorLine text={agent.error} />;
		case "ready":
			return <Panel agent={agent.held} route={route} session={session} />;
	}
}

type Agent = SessionAgent<typeof AGENT_READ>;

function Panel({
	session,
	route,
	agent,
}: Omit<SidePartProps<ThreadsSpot>, "conversation"> & { readonly agent: Agent }) {
	const { t } = useMessages(messages);
	const spot = route.value;
	const { waiting, failed } = useWaiting();
	const open = agent.data.subagents.rows;
	const needs = open.filter(({ conversation }) => waiting.get(session)?.has(conversation) === true).length;
	if (spot?.kind === "thread")
		return (
			<ThreadView
				agent={agent}
				conversation={spot.conversation}
				key={spot.conversation}
				onBack={() => route.go(undefined)}
				session={session}
			/>
		);
	const shown = spot?.kind ?? "threads";
	return (
		<div className={styles.panel} data-projects-panel="">
			<div className={styles.panelHead}>
				<Button
					aria-pressed={shown === "threads"}
					className={styles.tab}
					hierarchy="tertiary"
					onClick={() => route.replace(undefined)}
				>
					{t("threads")}
					{needs === 0 ? null : (
						<span aria-label={t("needsCount", needs)} className={styles.badge} role="img">
							{needs}
						</span>
					)}
				</Button>
				<Button
					aria-pressed={shown === "context"}
					className={styles.tab}
					hierarchy="tertiary"
					onClick={() => route.replace({ kind: "context" })}
				>
					{t("context")}
				</Button>
				<IconButton
					aria-label={t("settings")}
					aria-pressed={shown === "settings"}
					className={styles.gear}
					data-projects-gear=""
					density="compact"
					hierarchy="tertiary"
					onClick={() => route.replace(shown === "settings" ? undefined : { kind: "settings" })}
				>
					<SettingsIcon />
				</IconButton>
			</div>
			{shown === "context" ? (
				<ContextView agent={agent} session={session} />
			) : shown === "settings" ? (
				<SettingsView session={session} />
			) : (
				<ThreadList
					agent={agent}
					failed={failed}
					onOpen={(conversation) => route.go({ kind: "thread", conversation })}
					session={session}
					waiting={waiting}
				/>
			)}
		</div>
	);
}

function ThreadList({
	session,
	agent,
	waiting,
	failed,
	onOpen,
}: {
	readonly session: SessionId;
	readonly agent: Agent;
	readonly waiting: Waiting;
	readonly failed: boolean;
	readonly onOpen: (conversation: ConversationKey) => void;
}) {
	const { t } = useMessages(messages);
	const project = useProject(session, READ);
	const [query, setQuery] = useState("");
	// The groups folded or unfolded by hand; resolved threads start folded.
	const [folds, setFolds] = useState<ReadonlyMap<Group | "artifacts", boolean>>(new Map([["resolved", true]]));
	const fold = (group: Group | "artifacts") => setFolds((now) => new Map(now).set(group, now.get(group) !== true));
	const isNew = useIsNew(session);
	const { subagents, archivedSubagents } = agent.data;
	const held = project.kind === "ready" ? project.held : undefined;
	const { notes, outputs, pulls } = held?.data ?? NOTHING;
	const questions = waiting.get(session) ?? NO_QUESTIONS;
	const groups = useMemo(
		() =>
			threadGroups(
				{ open: subagents.rows, archived: archivedSubagents.rows, notes, outputs, pulls, questions },
				query,
			),
		[subagents, archivedSubagents, notes, outputs, pulls, questions, query],
	);
	usePullRefresh(held, outputs);
	const side = useSessionSide();
	const location = useConversationLocation(session, undefined);
	const own = location.kind === "ready" ? location.chosen?.machine : undefined;
	const machines = useMachines(session);
	const nameOf = (machine: string | undefined) =>
		machine === undefined || machine === own || machines.kind !== "ready"
			? undefined
			: machines.rows.find((row) => row.machine === machine)?.name;
	const made = Object.values(outputs).flatMap((output) => output.files);
	const [byMachine, holders] = useMachineFiles(
		session,
		made.map(({ machine }) => machine),
	);
	const searching = query.trim() !== "";
	const none = GROUPS.every((group) => groups.get(group)?.length === 0);
	return (
		<>
			{holders}
			<div className={styles.search}>
				<SearchField autoFocus={false} onChange={setQuery} placeholder={t("searchThreads")} value={query} />
			</div>
			<div className={styles.list}>
				{project.kind === "none" ? <NotProject session={session} /> : null}
				{project.kind === "failed" ? <ErrorLine text={project.error} /> : null}
				{failed ? <ErrorLine text={t("needsFailed")} /> : null}
				{searching ? null : (
					<Artifacts folded={folds.get("artifacts") === true} onFold={() => fold("artifacts")} session={session} />
				)}
				{GROUPS.map((group) => {
					const threads = groups.get(group) ?? [];
					if (threads.length === 0) return null;
					const folded = folds.get(group) === true && !searching;
					const heading = t(HEADINGS[group], threads.length);
					return (
						<section aria-label={heading} className={styles.group} data-projects-group={group} key={group}>
							<Heading folded={folded} onFold={() => fold(group)}>
								{heading}
							</Heading>
							{folded
								? null
								: threads.map((thread) => (
										<ThreadRow
											isNew={isNew(thread)}
											key={thread.conversation}
											onFile={
												side === undefined
													? undefined
													: (output) => side.open(FilePane, output, { pending: true })
											}
											onOpen={onOpen}
											thread={thread}
											machine={nameOf(thread.machine)}
											url={(file, ctx) => pictureUrl(byMachine, file, ctx)}
										/>
									))}
						</section>
					);
				})}
				{!none ? null : searching ? <Text className={styles.empty}>{t("noMatch")}</Text> : <NoThreads />}
			</div>
		</>
	);
}

const HEADINGS = {
	needs: "groupNeeds",
	ready: "groupReady",
	waiting: "groupWaiting",
	failed: "groupFailed",
	working: "groupWorking",
	idle: "groupIdle",
	resolved: "groupResolved",
} as const satisfies Record<Group, string>;

/** One thread: its name, Resolve or Reopen, and its conversation with a composer for those who may write. */
function ThreadView({
	session,
	conversation,
	agent,
	onBack,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly agent: Agent;
	readonly onBack: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(agent);
	const open = agent.data.subagents.rows.find((row) => row.conversation === conversation);
	const archived = agent.data.archivedSubagents.rows.find((row) => row.conversation === conversation);
	useSee(session, conversation, (open ?? archived)?.lastActivityAt);
	const archive = agent.can.archive;
	// Resolving stops a thread, so it is offered only once the thread rests.
	const offers = archive !== undefined && (archived !== undefined || (open !== undefined && open.run.kind !== "busy"));
	const feed = useHeld(AgentConversation, { session, conversation }, NO_READ);
	const writes = feed.kind === "ready" && feed.held.can.send !== undefined;
	const composer = useRef<SessionComposerHandle>(null);
	const quote = useCallback((quoted: Quote) => composer.current?.quote(quoted), []);
	const pickModel = useCallback(() => composer.current?.pickModel(), []);
	return (
		<div className={styles.panel} data-projects-thread-view={conversation}>
			<div className={styles.panelHead}>
				<IconButton aria-label={t("back")} density="compact" hierarchy="tertiary" onClick={onBack}>
					<ArrowBackIcon />
				</IconButton>
				<h2 className={styles.threadTitle}>{(open ?? archived)?.name ?? t("thread")}</h2>
				{offers ? (
					<Button
						data-projects-resolve=""
						density="compact"
						hierarchy="tertiary"
						onClick={() =>
							void action.run((ctx) =>
								archive.archiveAgent({ conversation, archived: archived === undefined }, ctx),
							)
						}
						pending={action.pending}
					>
						{t(archived === undefined ? "resolve" : "reopen")}
					</Button>
				) : null}
			</div>
			<ErrorLine text={action.error} />
			<AttachDrop to={composer}>
				<div className={styles.conversation}>
					<Transcript
						conversation={conversation}
						onPickModel={writes ? pickModel : undefined}
						onQuote={writes ? quote : undefined}
						session={session}
					/>
					{writes ? (
						<TranscriptDock>
							<SessionComposer conversation={conversation} ref={composer} session={session} />
						</TranscriptDock>
					) : null}
				</div>
			</AttachDrop>
		</div>
	);
}
