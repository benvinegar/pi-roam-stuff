// The project's context: the instructions its agents get, what is pinned, and one list of its files and artifacts, with
// what adds to it (an upload, a drop, a folder or a file of the machine).

import { Button, IconButton, Text, TextArea } from "@earendil-works/elanor-react";
import { formatBytes, type SessionId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CloseIcon,
	DescriptionIcon,
	ErrorLine,
	FolderIcon,
	KeepIcon,
	KeepOffIcon,
	Menu,
	RefreshIcon,
	SearchField,
	useAction,
	useKindIcon,
	useMessages,
	useNames,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { FilePane, FilePicker, FilesPane, FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import type { SessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type DragEvent, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { FILES_AT_ONCE, GOAL_MAX, type Pin, type ProjectFile } from "./contract.ts";
import { type Item, listItems, pinKey, type SortBy } from "./items.ts";
import { messages } from "./messages.ts";
import { NotProject } from "./not-project.tsx";
import { useProjectFiles } from "./project-files.ts";
import { useProject } from "./project-hold.ts";
import styles from "./projects.module.css";
import { hasThumbnail, Thumbnail } from "./thumbnail.tsx";

const READ = ["goal", "files", "pins"] as const;
const NO_FILES: readonly ProjectFile[] = [];
const NO_PINS: readonly Pin[] = [];

/** What a dragged row carries: its key. A type of its own, so nothing else dropped here is taken for a row. */
const DRAGGED = "application/x-benv-projects-item";

const FOLDER_SHEET = "add-folder";
const FILE_SHEET = "add-file";

export function ContextView({
	session,
	agent,
}: {
	readonly session: SessionId;
	readonly agent: SessionAgent<readonly ["subagents", "archivedSubagents"]>;
}) {
	const { t } = useMessages(messages);
	const project = useProject(session, READ);
	const held = project.kind === "ready" ? project.held : undefined;
	const edit = held?.can.edit;
	const files = held?.data.files ?? NO_FILES;
	const pins = held?.data.pins ?? NO_PINS;
	// Which threads run: a thread that stopped may have left files.
	const runs = agent.data.subagents.rows.map(({ conversation, run }) => `${conversation}${run.kind}`).join();
	const source = useProjectFiles(session, files, pins, runs);
	const { machine, where } = source;
	const action = useAction(held);
	const sheet = useSheet();
	const side = useSessionSide();
	const input = useRef<HTMLInputElement>(null);
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState<SortBy>({ by: "changed", down: true });
	const [over, setOver] = useState(false);
	const pinned = useMemo(() => new Set(pins.map(pinKey)), [pins]);
	const rows = useMemo(() => listItems(source.items, query, sort), [source.items, query, sort]);
	const top = useMemo(
		() => pins.flatMap((pin) => source.items.find(({ key }) => key === pinKey(pin)) ?? []).toReversed(),
		[pins, source.items],
	);

	const add = (paths: readonly string[]) => {
		if (edit === undefined || where === undefined) return;
		void action.overlap((ctx) =>
			edit.addFiles({ files: paths.map((path) => ({ machine: where.machine, path })) }, ctx),
		);
	};
	const setPin = (pin: Pin, on: boolean) => {
		if (edit !== undefined) void action.overlap((ctx) => edit.setPin({ pin, pinned: on }, ctx));
	};
	/** Uploads files of this browser to the session's uploads, adds them, and pins them when they were dropped there. */
	const upload = (list: readonly File[], pin: boolean) => {
		if (edit === undefined || where === undefined || machine === undefined || list.length === 0) return;
		void action.overlap(async (ctx) => {
			for (const file of list.slice(0, FILES_AT_ONCE)) {
				const slot = await machine.plain.attach({ name: file.name }, ctx);
				const answer = await fetch(slot.url, { method: "PUT", body: file });
				if (!answer.ok) throw new Error(t("uploadFailed", file.name));
				const added = { machine: where.machine, path: slot.path };
				await edit.addFiles({ files: [added] }, ctx);
				if (pin) await edit.setPin({ pin: { kind: "file", file: added }, pinned: true }, ctx);
			}
		});
	};
	const mayUpload = edit !== undefined && machine !== undefined;
	const takes = ({ dataTransfer }: DragEvent) =>
		edit !== undefined &&
		(dataTransfer.types.includes(DRAGGED) || (mayUpload && dataTransfer.types.includes("Files")));
	const drop = (event: DragEvent, pin: boolean) => {
		if (!takes(event)) return;
		event.preventDefault();
		event.stopPropagation();
		setOver(false);
		const key = event.dataTransfer.getData(DRAGGED);
		const item = source.items.find((each) => each.key === key);
		if (item !== undefined) {
			if (pin) setPin(item.pin, true);
		} else upload([...event.dataTransfer.files], pin);
	};
	const allow = (event: DragEvent) => {
		if (takes(event)) event.preventDefault();
	};
	const open = (item: Item) => {
		if (item.kind === "thing") side?.open(item.thing);
		else if (item.kind === "folder") side?.open(FilesPane, { spot: item.file });
		else side?.open(FilePane, item.file, { pending: true });
	};
	const row = (item: Item, list: "pinned" | "all") => (
		<ItemRow
			item={item}
			key={item.key}
			list={list}
			onOpen={side === undefined ? undefined : () => open(item)}
			onPin={edit === undefined ? undefined : () => setPin(item.pin, !pinned.has(item.key))}
			onRemove={
				edit === undefined || list === "pinned" || item.kind === "thing" || !item.added
					? undefined
					: () => void action.overlap((ctx) => edit.removeFile({ file: item.file }, ctx))
			}
			pinned={pinned.has(item.key)}
			url={
				item.kind === "thing" || machine === undefined || item.file.machine !== where?.machine
					? undefined
					: async (ctx) => (await machine.plain.download({ path: item.file.path }, ctx)).url
			}
		/>
	);

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: dropping a file has its own control, Upload files… in the + menu.
		<div className={styles.context} onDragOver={allow} onDrop={(event) => drop(event, false)}>
			{project.kind === "none" ? <NotProject session={session} /> : null}
			{project.kind === "failed" ? <ErrorLine text={project.error} /> : null}
			{held === undefined ? null : <Instructions held={held} />}
			{held === undefined || (edit === undefined && top.length === 0) ? null : (
				<section aria-label={t("pinned")} className={styles.field} data-projects-pinned="">
					<h3 className={styles.fieldTitle}>{t("pinned")}</h3>
					{top.length === 0 ? null : <ul className={styles.items}>{top.map((item) => row(item, "pinned"))}</ul>}
					{edit === undefined ? null : (
						// biome-ignore lint/a11y/noStaticElementInteractions: each row's Pin button does the same.
						<div
							className={styles.dropZone}
							data-over={over || undefined}
							data-projects-drop=""
							onDragEnter={(event) => setOver(takes(event))}
							onDragLeave={() => setOver(false)}
							onDragOver={allow}
							onDrop={(event) => drop(event, true)}
						>
							{t("dropToPin")}
						</div>
					)}
				</section>
			)}
			<section aria-label={t("allFiles")} className={styles.field} data-projects-files="">
				<div className={styles.filesHead}>
					<h3 className={styles.fieldTitle}>{t("allFiles")}</h3>
					<IconButton aria-label={t("refresh")} density="compact" hierarchy="tertiary" onClick={source.refresh}>
						<RefreshIcon />
					</IconButton>
					{mayUpload ? (
						<Menu.Root>
							<Menu.Trigger
								render={
									<IconButton
										aria-label={t("addToProject")}
										data-projects-add=""
										density="compact"
										hierarchy="tertiary"
									/>
								}
							>
								<AddIcon />
							</Menu.Trigger>
							<Menu.Portal>
								<Menu.Positioner align="end" sideOffset={4}>
									<Menu.Popup>
										<Menu.Item closeOnClick onClick={() => input.current?.click()}>
											{t("uploadFiles")}
										</Menu.Item>
										<Menu.Item closeOnClick onClick={() => sheet.open(FILE_SHEET)}>
											{t("addFile")}
										</Menu.Item>
										<Menu.Item closeOnClick onClick={() => sheet.open(FOLDER_SHEET)}>
											{t("addFolder")}
										</Menu.Item>
									</Menu.Popup>
								</Menu.Positioner>
							</Menu.Portal>
						</Menu.Root>
					) : null}
					<input
						aria-label={t("uploadFiles")}
						data-projects-upload=""
						hidden
						multiple
						onChange={(event) => {
							upload([...(event.currentTarget.files ?? [])], false);
							event.currentTarget.value = "";
						}}
						ref={input}
						type="file"
					/>
				</div>
				<ErrorLine text={action.error} />
				<SearchField autoFocus={false} onChange={setQuery} placeholder={t("searchFiles")} value={query} />
				<div className={styles.columns}>
					<SortButton by="name" onSort={setSort} sort={sort} />
					<SortButton by="changed" onSort={setSort} sort={sort} />
				</div>
				{rows.length === 0 ? (
					<Text className={styles.hint}>{t(query.trim() === "" ? "noFiles" : "noFileMatch")}</Text>
				) : (
					<ul className={styles.items}>{rows.map((item) => row(item, "all"))}</ul>
				)}
				{source.cut && where !== undefined && side !== undefined ? (
					<Button
						hierarchy="tertiary"
						onClick={() => side.open(FilesPane, { spot: { machine: where.machine, path: where.folder } })}
					>
						{t("moreInFolder")}
					</Button>
				) : null}
			</section>
			{where !== undefined && sheet.isOpen(FOLDER_SHEET) ? (
				<FolderPicker
					machine={where.machine}
					onClose={sheet.close}
					onPick={(path) => {
						add([path]);
						sheet.close();
					}}
					workspace={session}
				/>
			) : null}
			{where !== undefined && sheet.isOpen(FILE_SHEET) ? (
				<FilePicker
					machine={where.machine}
					onClose={sheet.close}
					onPick={(path) => {
						add([path]);
						sheet.close();
					}}
					start={where.folder}
					workspace={session}
				/>
			) : null}
		</div>
	);
}

type HeldProject = Extract<ReturnType<typeof useProject<typeof READ>>, { readonly kind: "ready" }>["held"];

/** How long after the last key the instructions save. */
const SAVE_AFTER_MS = 800;

/** The instructions: saved a moment after the person stops typing, or leaves the field; what was typed stays until it is. */
function Instructions({ held }: { readonly held: HeldProject }) {
	const { t } = useMessages(messages);
	const edit = held.can.edit;
	const action = useAction(held);
	const [draft, setDraft] = useState<string>();
	const { goal } = held.data;
	const save = async () => {
		if (edit === undefined || draft === undefined) return;
		if (draft === goal && !action.pending) return setDraft(undefined);
		const result = await action.overlap((ctx) => edit.setGoal({ goal: draft }, ctx));
		if (result.kind === "done") setDraft((now) => (now === draft ? undefined : now));
	};
	const saveNow = useEffectEvent(() => void save());
	useEffect(() => {
		if (draft === undefined) return;
		const timer = setTimeout(saveNow, SAVE_AFTER_MS);
		return () => clearTimeout(timer);
	}, [draft]);
	return (
		<section className={styles.field}>
			<h3 className={styles.fieldTitle}>{t("instructions")}</h3>
			{edit === undefined ? (
				<Text>{goal === "" ? t("noInstructions") : goal}</Text>
			) : (
				<TextArea
					aria-label={t("instructions")}
					className={styles.instructions}
					data-projects-instructions=""
					maxLength={GOAL_MAX}
					onBlur={() => void save()}
					onChange={(event) => setDraft(event.currentTarget.value)}
					placeholder={t("instructionsHint")}
					rows={3}
					value={draft ?? goal}
				/>
			)}
			<ErrorLine text={action.error} />
		</section>
	);
}

function SortButton({
	by,
	sort,
	onSort,
}: {
	readonly by: SortBy["by"];
	readonly sort: SortBy;
	readonly onSort: (sort: SortBy) => void;
}) {
	const { t } = useMessages(messages);
	const on = sort.by === by;
	return (
		<button
			aria-pressed={on}
			className={styles.sort}
			// Names start at A, times at the newest.
			onClick={() => onSort({ by, down: on ? !sort.down : by === "changed" })}
			type="button"
		>
			{t(by)}
			{on ? <span aria-hidden>{sort.down ? " ↓" : " ↑"}</span> : null}
		</button>
	);
}

function ItemRow({
	item,
	list,
	pinned,
	url,
	onOpen,
	onPin,
	onRemove,
}: {
	readonly item: Item;
	readonly list: "pinned" | "all";
	readonly pinned: boolean;
	readonly url: Parameters<typeof Thumbnail>[0]["url"] | undefined;
	readonly onOpen: (() => void) | undefined;
	readonly onPin: (() => void) | undefined;
	readonly onRemove: (() => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const iconOf = useKindIcon();
	const missing = item.kind === "missing";
	const Icon =
		item.kind === "thing" ? iconOf(item.thingKind as never) : item.kind === "folder" ? FolderIcon : DescriptionIcon;
	const about =
		item.kind === "thing"
			? t("created", names.kind(item.thingKind as never))
			: item.kind === "missing"
				? t("missing")
				: item.kind === "folder"
					? t(item.own === true ? "projectFolder" : "folderItem")
					: item.kind === "file"
						? [
								item.name.includes(".") ? item.name.split(".").at(-1)?.toUpperCase() : t("fileItem"),
								formatBytes(item.size),
							].join(" · ")
						: t("fileItem");
	return (
		<li
			className={styles.item}
			data-projects-item={item.kind}
			draggable={onPin !== undefined}
			onDragStart={(event) => event.dataTransfer.setData(DRAGGED, item.key)}
		>
			<button
				className={styles.itemOpen}
				disabled={onOpen === undefined || missing}
				onClick={onOpen}
				title={item.kind === "thing" ? item.name : item.file.path}
				type="button"
			>
				{item.kind === "file" && url !== undefined && hasThumbnail(item.name, item.size) ? (
					<Thumbnail url={url} version={`${item.key}:${item.at}`} />
				) : (
					<span className={styles.thumbnail}>
						<Icon />
					</span>
				)}
				<span className={styles.itemName}>{item.name}</span>
				<span className={styles.itemAbout}>{about}</span>
				{item.at === undefined ? null : <TimeAgo at={item.at} className={styles.itemTime} />}
			</button>
			<span className={styles.itemActions}>
				{onRemove === undefined ? null : (
					<IconButton
						aria-label={t("remove", item.name)}
						density="compact"
						hierarchy="tertiary"
						onClick={onRemove}
					>
						<CloseIcon />
					</IconButton>
				)}
				{onPin === undefined ? null : (
					<IconButton
						aria-label={t(pinned ? "unpin" : "pin", item.name)}
						data-projects-pin={list}
						density="compact"
						hierarchy="tertiary"
						onClick={onPin}
					>
						{pinned ? <KeepOffIcon /> : <KeepIcon />}
					</IconButton>
				)}
			</span>
		</li>
	);
}
