// Where a project's threads may run: the machines a person ticked, and what keeps threads to them. No server or page
// code.

import type { Place } from "./contract.ts";

/** A machine as the orchestrator's prompt lists it: where threads start on it, and how many open ones it has. */
export function placeLine({ name, machine, folder }: Place, threads: number): string {
	const busy = threads === 0 ? "no open threads" : threads === 1 ? "1 open thread" : `${threads} open threads`;
	return `${name}: \`location: { machine: "${machine}", folder: "${folder}" }\` (${busy})`;
}

/**
 * Why a thread may not start on `machine` (none: it works nowhere), or nothing: with no machine ticked, threads run
 * where the project does.
 */
export function notHere(machine: string | undefined, places: readonly Place[]): string | undefined {
	if (places.length === 0 || places.some((place) => place.machine === machine)) return undefined;
	const lines = places.map((place) => placeLine(place, 0).replace(/ \(.*\)$/, "")).join("; ");
	return `projects: the person chose where this project's threads run. Start it with one of these: ${lines}. If the work can only be done elsewhere, ask the person to tick that machine in the project's settings (the gear beside Context).`;
}
