// The project's context: the instructions its agents get, what is pinned, and one list of its files and artifacts, with
// what adds to it (an upload, a drop, a folder or a file of the machine).

import { Button, IconButton, Text, TextArea } from "@earendil-works/elanor-react";
import { type Context, formatBytes, type SessionId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CheckRow,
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
import { FILES_AT_ONCE, GOAL_MAX, MEMORY_MAX, type Pin, type ProjectFile } from "./contract.ts";
import { type Item, listItems, pinKey, type SortBy } from "./items.ts";
import { pictureUrl } from "./machine-files.tsx";
import { messages } from "./messages.ts";
import { NotProject } from "./not-project.tsx";
import { PlacesView } from "./places-view.tsx";
import { useProjectFiles } from "./project-files.ts";
import { useProject } from "./project-hold.ts";
import styles from "./projects.module.css";
import { hasThumbnail, Thumbnail } from "./thumbnail.tsx";

const READ = ["goal", "files", "pins", "memory", "reacts", "places"] as const;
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
			url={item.kind === "thing" ? undefined : (ctx) => pictureUrl(source.byMachine, item.file, ctx)}
		/>
	);

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: dropping a file has its own control, Upload files… in the + menu.
		<div className={styles.context} onDragOver={allow} onDrop={(event) => drop(event, false)}>
			{source.holders}
			{project.kind === "none" ? <NotProject session={session} /> : null}
			{project.kind === "failed" ? <ErrorLine text={project.error} /> : null}
			{held === undefined ? null : (
				<>
					<EditedText
						hint={t("instructionsHint")}
						max={GOAL_MAX}
						name="instructions"
						none={t("noInstructions")}
						save={edit === undefined ? undefined : (goal, _was, ctx) => edit.setGoal({ goal }, ctx)}
						title={t("instructions")}
						value={held.data.goal}
					/>
					<EditedText
						hint={t("memoryHint")}
						max={MEMORY_MAX}
						name="memory"
						none={t("noMemory")}
						save={edit === undefined ? undefined : (memory, was, ctx) => edit.setMemory({ memory, was }, ctx)}
						title={t("memory")}
						value={held.data.memory}
					/>
					<PlacesView
						onChange={
							edit === undefined
								? undefined
								: (machine, place) =>
										void action.overlap((ctx) =>
											edit.setPlace({ machine, ...(place === undefined ? {} : { place }) }, ctx),
										)
						}
						places={held.data.places}
						session={session}
					/>
					<CheckRow
						checked={held.data.reacts}
						data={{ "data-projects-reacts": "" }}
						disabled={edit === undefined}
						description={t("reactsHint")}
						label={t("reacts")}
						onChange={(reacts) => {
							if (edit !== undefined) void action.overlap((ctx) => edit.setReacts({ reacts }, ctx));
						}}
					/>
				</>
			)}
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

/** How long after the last key a text saves. */
const SAVE_AFTER_MS = 800;

/**
 * A text of the project a person edits: saved a moment after they stop typing, or leave the field; what was typed stays
 * until it is. `save` gets the text the edit started from too, as agents may have added to it since.
 */
function EditedText({
	name,
	title,
	hint,
	none,
	value,
	max,
	save,
}: {
	readonly name: string;
	readonly title: string;
	readonly hint: string;
	readonly none: string;
	readonly value: string;
	readonly max: number;
	readonly save: ((text: string, was: string, ctx: Context) => Promise<unknown>) | undefined;
}) {
	const action = useAction();
	const [draft, setDraft] = useState<{ readonly text: string; readonly was: string }>();
	const write = async () => {
		// One write at a time: the next starts from the text this one saves.
		if (save === undefined || draft === undefined || action.pending) return;
		const { text, was } = draft;
		if (text === was) return setDraft(undefined);
		const result = await action.run((ctx) => save(text, was, ctx));
		if (result.kind === "done")
			setDraft((now) => (now === undefined || now.text === text ? undefined : { text: now.text, was: text }));
	};
	const writeNow = useEffectEvent(() => void write());
	const text = draft?.text;
	const { pending } = action;
	// Again once a write is in: what was typed meanwhile is still to save.
	useEffect(() => {
		if (text === undefined || pending) return;
		const timer = setTimeout(writeNow, SAVE_AFTER_MS);
		return () => clearTimeout(timer);
	}, [text, pending]);
	return (
		<section className={styles.field}>
			<h3 className={styles.fieldTitle}>{title}</h3>
			{save === undefined ? (
				<Text>{value === "" ? none : value}</Text>
			) : (
				<TextArea
					aria-label={title}
					className={styles.instructions}
					data-projects-text={name}
					maxLength={max}
					onBlur={() => void write()}
					onChange={(event) => {
						const typed = event.currentTarget.value;
						setDraft((now) => ({ text: typed, was: now?.was ?? value }));
					}}
					placeholder={hint}
					rows={3}
					value={text ?? value}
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
