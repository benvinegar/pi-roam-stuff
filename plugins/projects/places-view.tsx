// Where the project's threads run: the machines the person may use here, each ticked or not, with the folder threads
// start in and whether their builds and tests go to a Boxery VM there.

import { Button, Text } from "@earendil-works/elanor-react";
import type { SessionId, Static } from "@earendil-works/pi-roam/v1";
import type { MachineRow as Row } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { CheckRow, ErrorLine, useHeld, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import type { Place } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./projects.module.css";

type Machine = Static<typeof Row>;

/** The section; nothing while there is only one machine to run on and none was ticked. */
export function PlacesView({
	session,
	places,
	onChange,
}: {
	readonly session: SessionId;
	readonly places: readonly Place[];
	/** Sets a machine's place, or takes it off; left out for a reader. */
	readonly onChange: ((machine: Place["machine"], place: Place | undefined) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const machines = useMachines(session);
	if (machines.kind === "failed") return <ErrorLine text={machines.error} />;
	if (machines.kind !== "ready") return null;
	const rows = machines.rows.filter(
		({ agentsWork, machine }) => agentsWork || places.some((place) => place.machine === machine),
	);
	// Ticked, then taken away from this project: shown so that it can be unticked.
	const gone = places.filter((place) => !rows.some(({ machine }) => machine === place.machine));
	if (rows.length < 2 && places.length === 0) return null;
	return (
		<section aria-label={t("places")} className={styles.field} data-projects-places="">
			<h3 className={styles.fieldTitle}>{t("places")}</h3>
			<Text className={styles.hint}>{t(places.length === 0 ? "placesNone" : "placesSome")}</Text>
			{rows.map((row) => (
				<MachineChoice
					key={row.machine}
					onChange={onChange}
					place={places.find((place) => place.machine === row.machine)}
					row={row}
					session={session}
				/>
			))}
			{gone.map((place) => (
				<CheckRow
					checked
					description={t("placeGone")}
					disabled={onChange === undefined}
					key={place.machine}
					label={place.name}
					onChange={() => onChange?.(place.machine, undefined)}
				/>
			))}
			<Text className={styles.hint}>{t("placesFrom")}</Text>
		</section>
	);
}

const HOME = ["home"] as const;
const SHEET = "place-folder";

function MachineChoice({
	session,
	row,
	place,
	onChange,
}: {
	readonly session: SessionId;
	readonly row: Machine;
	readonly place: Place | undefined;
	readonly onChange: ((machine: Place["machine"], place: Place | undefined) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const files = useHeld(Files, { workspace: session, machine: row.machine }, HOME);
	const read = files.kind === "ready" ? files.held.data.home : undefined;
	const home = read?.kind === "found" ? read.home : undefined;
	const change = (over: Partial<Place>) => {
		if (place !== undefined) onChange?.(row.machine, { ...place, ...over });
	};
	return (
		<div className={styles.place} data-projects-place={row.name}>
			<CheckRow
				checked={place !== undefined}
				// Ticked at its home folder, so not before the machine answered; a ticked one can always be taken off.
				disabled={onChange === undefined || (place === undefined && home === undefined)}
				label={row.name}
				onChange={(on) => {
					if (!on) onChange?.(row.machine, undefined);
					else if (home !== undefined)
						onChange?.(row.machine, {
							machine: row.machine,
							name: row.name.slice(0, 200),
							folder: home,
							vms: false,
						});
				}}
				{...(home === undefined && files.kind !== "loading" ? { description: t("placeOffline") } : {})}
			/>
			{place === undefined ? null : (
				<div className={styles.placeMore}>
					<Button
						density="compact"
						disabled={onChange === undefined || home === undefined}
						hierarchy="tertiary"
						onClick={() => sheet.open(SHEET)}
						title={place.folder}
					>
						{t(
							"placeFolder",
							home !== undefined && place.folder.startsWith(home)
								? `~${place.folder.slice(home.length)}`
								: place.folder,
						)}
					</Button>
					<CheckRow
						checked={place.vms}
						data={{ "data-projects-vms": "" }}
						description={t("placeVmsHint")}
						disabled={onChange === undefined}
						label={t("placeVms")}
						onChange={(vms) => change({ vms })}
					/>
				</div>
			)}
			{sheet.isOpen(SHEET) && place !== undefined ? (
				<FolderPicker
					machine={row.machine}
					onClose={sheet.close}
					onPick={(folder) => {
						change({ folder });
						sheet.close();
					}}
					start={place.folder}
					workspace={session}
				/>
			) : null}
		</div>
	);
}
