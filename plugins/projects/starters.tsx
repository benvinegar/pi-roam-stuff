// Ways to begin a new project, under its empty conversation's composer: each puts a first message in the composer for
// the person to change and send. Gone once the orchestrator has something to do.

import { Button, Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import {
	AppsIcon,
	CallSplitIcon,
	ErrorLine,
	HistoryIcon,
	TaskAltIcon,
	useAction,
	useMe,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { useProject } from "./project-hold.ts";
import styles from "./projects.module.css";

const READ = ["info", "activity"] as const;
const NO_READ = [] as const;
const SHEET = "start-with-repo";

export function Starters({ where, insert, focus }: ComposerButtonProps) {
	return where.session === undefined ? null : <ForSession focus={focus} insert={insert} session={where.session} />;
}

function ForSession({
	session,
	insert,
	focus,
}: Pick<ComposerButtonProps, "insert" | "focus"> & { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const project = useProject(session, NO_READ);
	const place = useWorkspace(session, READ);
	const location = useConversationLocation(session, undefined);
	const me = useMe();
	const sheet = useSheet();
	const held = project.kind === "ready" ? project.held : undefined;
	const action = useAction(held);
	if (held === undefined || place.kind !== "ready") return null;
	const { info, activity } = place.held.data;
	// Cast: a session's summary is checked against its kind's. None yet: nothing ever ran.
	const summary = activity.summary as SessionSummary | null;
	if (summary !== null && (summary.answeredAt !== 0 || summary.run !== "idle")) return null;
	const begin = (text: string) => {
		insert(text);
		focus();
	};
	const edit = held.can.edit;
	const machine = location.kind === "ready" ? location.chosen?.machine : undefined;
	const first = (me?.kind === "person" ? me.name : undefined)?.trim().split(/\s+/)[0];
	return (
		<section className={styles.starters} data-projects-starters="">
			<Text>
				{first === undefined || first === "" ? t("greetingPlain", info.name) : t("greeting", first, info.name)}
			</Text>
			<div className={styles.starterRow}>
				<Button
					density="compact"
					hierarchy="secondary"
					iconStart={<HistoryIcon />}
					onClick={() => begin(t("startRecentText"))}
				>
					{t("startRecent")}
				</Button>
				{edit === undefined || machine === undefined ? null : (
					<Button
						density="compact"
						hierarchy="secondary"
						iconStart={<CallSplitIcon />}
						onClick={() => sheet.open(SHEET)}
					>
						{t("startRepo")}
					</Button>
				)}
				<Button
					density="compact"
					hierarchy="secondary"
					iconStart={<TaskAltIcon />}
					onClick={() => begin(t("startPlanText"))}
				>
					{t("startPlan")}
				</Button>
				<Button
					density="compact"
					hierarchy="secondary"
					iconStart={<AppsIcon />}
					onClick={() => begin(t("startToolsText"))}
				>
					{t("startTools")}
				</Button>
			</div>
			<ErrorLine text={action.error} />
			{edit !== undefined && machine !== undefined && sheet.isOpen(SHEET) ? (
				<FolderPicker
					machine={machine}
					onClose={sheet.close}
					onPick={(path) => {
						void action.run((ctx) => edit.addFiles({ files: [{ machine, path }] }, ctx));
						sheet.close();
						begin(t("startRepoText", path));
					}}
					workspace={session}
				/>
			) : null}
		</section>
	);
}
