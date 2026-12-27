// The choice of an existing widget, document or board for a dashboard, from everywhere the reader can see. It stays where
// it lives: the dashboard shows it.

import { Button, Input, Text } from "@earendil-works/elanor-react";
import { matchesWords, PI_WORKSPACE, type ThingId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	SheetFrame,
	useAction,
	useKindIcon,
	useMessages,
	useNames,
	useSelection,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import { type Artifact, Artifacts } from "./contract.ts";
import styles from "./dashboards.module.css";
import { messages } from "./messages.ts";

export function PickArtifact({
	chosen,
	onPick,
	onClose,
}: {
	readonly chosen: ThingId | undefined;
	readonly onPick: (artifact: Artifact) => void;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const iconOf = useKindIcon();
	const artifacts = useSelection(Artifacts, { workspace: PI_WORKSPACE });
	const places = useTargetNames({
		workspaces: artifacts.kind === "ready" ? artifacts.rows.map(({ parent }) => parent) : [],
	});
	const more = useAction();
	const [query, setQuery] = useState("");
	const rows =
		artifacts.kind === "ready"
			? artifacts.rows.filter(({ name, parent }) =>
					matchesWords(`${name} ${places.workspaces.get(parent)?.name ?? ""}`, query),
				)
			: [];
	return (
		<SheetFrame onClose={onClose} title={t("pickTitle")}>
			<div className={styles.picker}>
				{artifacts.kind === "failed" ? <ErrorLine text={artifacts.error} /> : null}
				{artifacts.kind === "ready" && artifacts.rows.length > 0 ? (
					<Input
						aria-label={t("search")}
						onChange={(event) => setQuery(event.currentTarget.value)}
						placeholder={t("search")}
						value={query}
					/>
				) : null}
				{artifacts.kind === "ready" && rows.length === 0 ? (
					<Text className={styles.quiet}>{t(query.trim() === "" ? "nothingToPick" : "noMatch")}</Text>
				) : null}
				<ul className={styles.items}>
					{rows.map((row) => {
						const Icon = iconOf(row.kind);
						// The list holds things only.
						const thing = row.row as ThingId;
						return (
							<li key={thing}>
								<button
									aria-current={thing === chosen || undefined}
									className={styles.item}
									data-dashboards-choice={row.name}
									onClick={() => onPick({ workspace: row.parent, thing, name: row.name.slice(0, 200) })}
									type="button"
								>
									<Icon />
									<span className={styles.itemName}>{names.thing(row.kind, row.name)}</span>
									<span className={styles.itemPlace}>{places.workspaces.get(row.parent)?.name}</span>
									<TimeAgo at={row.touchedAt} className={styles.itemTime} />
								</button>
							</li>
						);
					})}
				</ul>
				{artifacts.kind === "ready" && artifacts.moreAfter ? (
					<Button
						hierarchy="tertiary"
						onClick={() => void more.run((ctx) => artifacts.more(ctx))}
						pending={more.pending}
					>
						{t("more")}
					</Button>
				) : null}
				<ErrorLine text={more.error} />
			</div>
		</SheetFrame>
	);
}
