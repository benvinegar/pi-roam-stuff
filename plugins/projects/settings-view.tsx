// The project's settings: the machines its threads run on, a line each, and whether threads follow up on their pull
// requests. What is set shows by itself; what a control does more than its name says is its tooltip.

import { Checkbox, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type SessionId, type Static } from "@earendil-works/pi-roam/v1";
import type { MachineRow as Row } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	FolderIcon,
	useAction,
	useHeld,
	useLinks,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { Place } from "./contract.ts";
import { messages } from "./messages.ts";
import { NotProject } from "./not-project.tsx";
import { useProject } from "./project-hold.ts";
import styles from "./projects.module.css";

const READ = ["places", "reacts"] as const;
const INFO = ["info"] as const;

type Machine = Static<typeof Row>;

export function SettingsView({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const project = useProject(session, READ);
	const held = project.kind === "ready" ? project.held : undefined;
	const location = useConversationLocation(session, undefined);
	const own = location.kind === "ready" ? (location.chosen ?? undefined) : undefined;
	const machines = useMachines(session);
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const links = useLinks();
	const action = useAction(held);
	if (project.kind === "none")
		return (
			<div className={styles.context}>
				<NotProject session={session} />
			</div>
		);
	if (project.kind === "failed") return <ErrorLine text={project.error} />;
	if (held === undefined) return null;
	const edit = held.can.edit;
	const { places, reacts } = held.data;
	const rows =
		machines.kind === "ready"
			? machines.rows.filter(
					({ agentsWork, machine }) => agentsWork || places.some((place) => place.machine === machine),
				)
			: [];
	const gone =
		machines.kind === "ready" ? places.filter((place) => !rows.some(({ machine }) => machine === place.machine)) : [];
	// With none ticked, threads run where the project does: that machine shows ticked, and is kept as others join it.
	const implied = places.length === 0 ? rows.find(({ machine }) => machine === own?.machine) : undefined;
	const placeOf = ({ machine }: Machine) =>
		implied !== undefined && machine === implied.machine
			? asPlace(implied, own)
			: places.find((place) => place.machine === machine);
	const ticked = implied === undefined ? places.length : 1;
	const set = (machine: Place["machine"], place: Place | undefined) => {
		if (edit === undefined) return;
		void action.overlap(async (ctx) => {
			const first = implied !== undefined && implied.machine !== machine ? asPlace(implied, own) : undefined;
			if (first !== undefined) await edit.setPlace({ machine: first.machine, place: first }, ctx);
			await edit.setPlace({ machine, ...(place === undefined ? {} : { place }) }, ctx);
		});
	};
	return (
		<div className={styles.context} data-projects-settings="">
			<section aria-label={t("places")} className={styles.field}>
				<div className={styles.filesHead}>
					<h3 className={styles.fieldTitle}>{t("places")}</h3>
					{pi.kind === "ready" ? (
						<button
							className={styles.quietLink}
							onClick={() =>
								links.open({ kind: "workspace", workspace: pi.held.data.info.workspace }, { kind: "settings" })
							}
							type="button"
						>
							{t("addMachine")}
						</button>
					) : null}
				</div>
				{machines.kind === "failed" ? <ErrorLine text={machines.error} /> : null}
				<ul className={styles.items}>
					{rows.map((row) => (
						<MachineLine
							key={row.machine}
							// One machine is always left to run on.
							last={ticked === 1 && placeOf(row) !== undefined}
							onChange={edit === undefined ? undefined : (place) => set(row.machine, place)}
							place={placeOf(row)}
							row={row}
							session={session}
						/>
					))}
					{gone.map((place) => (
						<li className={styles.machineLine} data-projects-place={place.name} key={place.machine}>
							<Tick
								checked
								disabled={edit === undefined}
								label={place.name}
								onChange={() => set(place.machine, undefined)}
							/>
							<Text className={styles.hint}>{t("placeGone")}</Text>
						</li>
					))}
				</ul>
			</section>
			<div className={styles.machineLine} data-projects-reacts="" title={t("reactsHint")}>
				<Tick
					checked={reacts}
					disabled={edit === undefined}
					label={t("reacts")}
					onChange={(on) => {
						if (edit !== undefined) void action.overlap((ctx) => edit.setReacts({ reacts: on }, ctx));
					}}
				/>
			</div>
			<ErrorLine text={action.error} />
		</div>
	);
}

/** The project's own machine as a place: threads start where the project works. */
function asPlace({ machine, name }: Machine, own: Location | undefined): Place | undefined {
	return own === undefined ? undefined : { machine, name: name.slice(0, 200), folder: own.folder, vms: false };
}

const HOME = ["home"] as const;
const SHEET = "place-folder";

/** One machine: ticked or not; ticked, the folder threads start in, and whether their builds go to a Boxery VM. */
function MachineLine({
	session,
	row,
	place,
	last,
	onChange,
}: {
	readonly session: SessionId;
	readonly row: Machine;
	readonly place: Place | undefined;
	readonly last: boolean;
	readonly onChange: ((place: Place | undefined) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const files = useHeld(Files, { workspace: session, machine: row.machine }, HOME);
	const read = files.kind === "ready" ? files.held.data.home : undefined;
	const home = read?.kind === "found" ? read.home : undefined;
	const offline = home === undefined && files.kind !== "loading" && read !== undefined;
	return (
		<li className={styles.machineLine} data-projects-place={row.name}>
			<Tick
				checked={place !== undefined}
				// Ticked at its home folder, so not before the machine answered.
				disabled={onChange === undefined || last || (place === undefined && home === undefined)}
				label={row.name}
				onChange={(on) => {
					if (!on) onChange?.(undefined);
					else if (home !== undefined)
						onChange?.({ machine: row.machine, name: row.name.slice(0, 200), folder: home, vms: false });
				}}
			/>
			{offline ? <Text className={styles.hint}>{t("placeOffline")}</Text> : null}
			{place === undefined ? null : (
				<>
					<button
						className={styles.folder}
						disabled={onChange === undefined || home === undefined}
						onClick={() => sheet.open(SHEET)}
						title={t("placeFolder", place.folder)}
						type="button"
					>
						<FolderIcon />
						<span className={styles.itemName}>
							{home !== undefined && (place.folder === home || place.folder.startsWith(`${home}/`))
								? `~${place.folder.slice(home.length)}`
								: place.folder}
						</span>
					</button>
					<button
						aria-pressed={place.vms}
						className={styles.toggle}
						data-projects-vms=""
						disabled={onChange === undefined}
						onClick={() => onChange?.({ ...place, vms: !place.vms })}
						title={t("placeVmsHint")}
						type="button"
					>
						{t("placeVms")}
					</button>
				</>
			)}
			{sheet.isOpen(SHEET) && place !== undefined ? (
				<FolderPicker
					machine={row.machine}
					onClose={sheet.close}
					onPick={(folder) => {
						onChange?.({ ...place, folder });
						sheet.close();
					}}
					start={place.folder}
					workspace={session}
				/>
			) : null}
		</li>
	);
}

function Tick({
	checked,
	disabled,
	label,
	onChange,
}: {
	readonly checked: boolean;
	readonly disabled: boolean;
	readonly label: string;
	readonly onChange: (checked: boolean) => void;
}) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: Elanor's checkbox is the control.
		<label className={styles.tick}>
			<Checkbox.Root checked={checked} disabled={disabled} onCheckedChange={(on) => onChange(on === true)}>
				<Checkbox.Indicator />
			</Checkbox.Root>
			<span className={styles.itemName}>{label}</span>
		</label>
	);
}
