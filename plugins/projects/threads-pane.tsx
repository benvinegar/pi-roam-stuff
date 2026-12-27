// The threads panel of a project's session: what it published and its threads by what they need, one thread's
// conversation with its composer in the same place, or the project's context. The threads are the session's subagents,
// read from its agent thing on the server: showing the list never wakes the session's worker.

import { Button, IconButton, Text, TextArea } from "@earendil-works/elanor-react";
import { checkValue, type SessionId } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ArrowBackIcon,
	ChevronRightIcon,
	ErrorLine,
	ExpandMoreIcon,
	NotAvailable,
	type RouteShape,
	SearchField,
	useAction,
	useHeld,
	useKindIcon,
	useMessages,
	useRegistry,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { ThingPages } from "@earendil-works/pi-roam/v1/web/kit";
import {
	type SessionAgent,
	SessionLocation,
	SessionMark,
	TimeAgo,
	useFailureWords,
	useSessionAgent,
} from "@earendil-works/pi-roam/v1/web/sessions";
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
import { GOAL_MAX } from "./contract.ts";
import type { ThreadsSpot } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { useMakeProject, useProject } from "./project-hold.ts";
import styles from "./projects.module.css";
import { GROUPS, type Group, type Thread, threadGroups } from "./threads.ts";
import { useWaiting } from "./waiting.ts";

/** The panel's piece of the address: none, `context`, or `thread/<conversation>`, checked. */
export const threadsRoute: RouteShape<ThreadsSpot> = {
	parse: ([first, key, ...inner]) => {
		if (first === undefined) return { value: undefined, inner: [] };
		if (first === "context" && key === undefined) return { value: { kind: "context" }, inner: [] };
		if (first !== "thread" || key === undefined || checkValue(ConversationKey, key) !== undefined) return undefined;
		return { value: { kind: "thread", conversation: key as ConversationKey }, inner };
	},
	format: (spot) => (spot === undefined ? [] : spot.kind === "context" ? ["context"] : ["thread", spot.conversation]),
};

const AGENT_READ = ["subagents", "archivedSubagents"] as const;
const NOTES = ["notes"] as const;
const GOAL = ["goal"] as const;
const NO_NOTES = {};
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
	const context = spot?.kind === "context";
	return (
		<div className={styles.panel} data-projects-panel="">
			<div className={styles.panelHead}>
				<Button
					aria-pressed={!context}
					className={styles.tab}
					hierarchy="tertiary"
					onClick={() => route.replace(undefined)}
				>
					{t("threads")}
				</Button>
				<Button
					aria-pressed={context}
					className={styles.tab}
					hierarchy="tertiary"
					onClick={() => route.replace({ kind: "context" })}
				>
					{t("context")}
				</Button>
			</div>
			{context ? (
				<ContextView session={session} />
			) : (
				<ThreadList
					agent={agent}
					onOpen={(conversation) => route.go({ kind: "thread", conversation })}
					session={session}
				/>
			)}
		</div>
	);
}

function ThreadList({
	session,
	agent,
	onOpen,
}: {
	readonly session: SessionId;
	readonly agent: Agent;
	readonly onOpen: (conversation: ConversationKey) => void;
}) {
	const { t } = useMessages(messages);
	const project = useProject(session, NOTES);
	const { waiting, failed } = useWaiting();
	const [query, setQuery] = useState("");
	const [unfolded, setUnfolded] = useState(false);
	const { subagents, archivedSubagents } = agent.data;
	const notes = project.kind === "ready" ? project.held.data.notes : NO_NOTES;
	const questions = waiting.get(session) ?? NO_QUESTIONS;
	const groups = useMemo(
		() => threadGroups({ open: subagents.rows, archived: archivedSubagents.rows, notes, questions }, query),
		[subagents, archivedSubagents, notes, questions, query],
	);
	const searching = query.trim() !== "";
	const none = GROUPS.every((group) => groups.get(group)?.length === 0);
	return (
		<>
			<div className={styles.search}>
				<SearchField autoFocus={false} onChange={setQuery} placeholder={t("searchThreads")} value={query} />
			</div>
			<div className={styles.list}>
				{project.kind === "none" ? <NotProject session={session} /> : null}
				{project.kind === "failed" ? <ErrorLine text={project.error} /> : null}
				{failed ? <ErrorLine text={t("needsFailed")} /> : null}
				{searching ? null : <Artifacts session={session} />}
				{GROUPS.map((group) => {
					const threads = groups.get(group) ?? [];
					if (threads.length === 0) return null;
					const folds = group === "resolved" && !searching;
					const heading = t(HEADINGS[group], threads.length);
					return (
						<section aria-label={heading} className={styles.group} data-projects-group={group} key={group}>
							{folds ? (
								<Button
									aria-expanded={unfolded}
									className={styles.fold}
									hierarchy="tertiary"
									iconEnd={unfolded ? <ExpandMoreIcon /> : <ChevronRightIcon />}
									onClick={() => setUnfolded(!unfolded)}
								>
									{heading}
								</Button>
							) : (
								<h3 className={styles.groupTitle}>{heading}</h3>
							)}
							{folds && !unfolded
								? null
								: threads.map((thread) => (
										<ThreadRow key={thread.conversation} onOpen={onOpen} thread={thread} />
									))}
						</section>
					);
				})}
				{none ? <Text className={styles.empty}>{t(searching ? "noMatch" : "noThreads")}</Text> : null}
			</div>
		</>
	);
}

const HEADINGS = {
	needs: "groupNeeds",
	failed: "groupFailed",
	working: "groupWorking",
	idle: "groupIdle",
	resolved: "groupResolved",
} as const satisfies Record<Group, string>;

function ThreadRow({
	thread,
	onOpen,
}: {
	readonly thread: Thread;
	readonly onOpen: (conversation: ConversationKey) => void;
}) {
	const { t } = useMessages(messages);
	const failure = useFailureWords(thread.reason === undefined ? undefined : { reason: thread.reason });
	const line = thread.group === "failed" ? (failure ?? thread.line) : thread.line;
	return (
		<button
			className={styles.thread}
			data-projects-thread={thread.conversation}
			onClick={() => onOpen(thread.conversation)}
			type="button"
		>
			<span className={styles.threadMark}>
				{thread.group === "needs" ? (
					<span aria-label={t("needsYou")} className={styles.needsDot} role="img" />
				) : (
					<SessionMark
						status={thread.group === "working" ? "working" : thread.group === "failed" ? "failed" : "idle"}
					/>
				)}
			</span>
			<span className={styles.threadName}>{thread.name}</span>
			<TimeAgo at={thread.at} className={styles.threadTime} />
			{line === undefined ? null : <span className={styles.threadLine}>{line}</span>}
		</button>
	);
}

/** The things living in the session that people open (documents, widgets, boards): what the project published. */
function Artifacts({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const things = useThings(session);
	const pages = useRegistry(ThingPages);
	const iconOf = useKindIcon();
	const side = useSessionSide();
	if (things.kind !== "ready" || side === undefined) return null;
	const rows = things.rows.filter(({ from, kind, hidden }) => {
		const page = pages?.get(kind)?.value;
		return from === null && !hidden && page !== undefined && page.views.length > 0 && page.configuration !== true;
	});
	if (rows.length === 0) return null;
	return (
		<section aria-label={t("artifacts")} className={styles.group} data-projects-artifacts="">
			<h3 className={styles.groupTitle}>{t("artifacts")}</h3>
			<div className={styles.artifacts}>
				{rows.map((row) => {
					const Icon = iconOf(row.kind);
					return (
						<button
							className={styles.artifact}
							key={row.thing}
							onClick={() => side.open(row.thing)}
							title={row.name}
							type="button"
						>
							<Icon />
							<span className={styles.artifactName}>{row.name}</span>
						</button>
					);
				})}
			</div>
		</section>
	);
}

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

/** The project's goal and where it works. */
function ContextView({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const project = useProject(session, GOAL);
	const held = project.kind === "ready" ? project.held : undefined;
	const edit = held?.can.edit;
	const action = useAction(held);
	const [draft, setDraft] = useState<string>();
	const goal = held?.data.goal ?? "";
	const save = async () => {
		if (edit === undefined || draft === undefined) return;
		if (draft === goal && !action.pending) return setDraft(undefined);
		const result = await action.overlap((ctx) => edit.setGoal({ goal: draft }, ctx));
		if (result.kind === "done") setDraft((now) => (now === draft ? undefined : now));
	};
	return (
		<div className={styles.context}>
			{project.kind === "none" ? <NotProject session={session} /> : null}
			{project.kind === "failed" ? <ErrorLine text={project.error} /> : null}
			{held === undefined ? null : (
				<section className={styles.field}>
					<h3 className={styles.fieldTitle}>{t("goal")}</h3>
					{edit === undefined ? (
						<Text>{goal === "" ? t("noGoal") : goal}</Text>
					) : (
						<TextArea
							aria-label={t("goal")}
							data-projects-goal=""
							maxLength={GOAL_MAX}
							onBlur={() => void save()}
							onChange={(event) => setDraft(event.currentTarget.value)}
							rows={6}
							value={draft ?? goal}
						/>
					)}
					<Text className={styles.hint}>{t("goalHint")}</Text>
					<ErrorLine text={action.error} />
				</section>
			)}
			<section className={styles.field}>
				<h3 className={styles.fieldTitle}>{t("worksIn")}</h3>
				<SessionLocation session={session} />
			</section>
		</div>
	);
}

const INFO = ["info"] as const;

/** Offers to turn a plain session into a project. */
function NotProject({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const place = useWorkspace(session, INFO);
	const makeProject = useMakeProject();
	const action = useAction();
	const name = place.kind === "ready" ? place.held.data.info.name : undefined;
	return (
		<div className={styles.notProject}>
			<Text>{t("notProject")}</Text>
			<Button
				disabled={name === undefined || makeProject === undefined}
				onClick={() => {
					if (name !== undefined && makeProject !== undefined)
						void action.run((ctx) => makeProject(session, name, ctx));
				}}
				pending={action.pending}
			>
				{t("makeProject")}
			</Button>
			<ErrorLine text={action.error} />
		</div>
	);
}
