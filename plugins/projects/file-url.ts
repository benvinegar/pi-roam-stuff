// Where the bytes of a project's file are, for a picture of it: on the machine the project works on, as the reader.

import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useCallback } from "react";
import type { ProjectFile } from "./contract.ts";
import { MAX_BYTES } from "./thumbnail.tsx";

const NO_READ = [] as const;

/** A call answering a file's address; it rejects for a file of another machine, too big a one, or while not held yet. */
export function useFileUrl(session: SessionId): (file: ProjectFile, ctx: Context) => Promise<string> {
	const location = useConversationLocation(session, undefined);
	const machine = location.kind === "ready" ? location.chosen?.machine : undefined;
	const hold = useHeld(Files, machine === undefined ? undefined : { workspace: session, machine }, NO_READ);
	const files = hold.kind === "ready" ? hold.held.plain : undefined;
	return useCallback(
		async (file, ctx) => {
			if (files === undefined || file.machine !== machine) throw new Error("projects: this file can't be read here");
			const { size } = await files.info({ path: file.path }, ctx);
			if (size > MAX_BYTES) throw new Error("projects: too big for a thumbnail");
			return (await files.download({ path: file.path }, ctx)).url;
		},
		[files, machine],
	);
}
