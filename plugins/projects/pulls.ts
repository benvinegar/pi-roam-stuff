// Pull requests' state, read on the server's machine with the GitHub CLI a person signed in there (`gh`). Without it, or
// where it may not read one, a pull request shows by its number alone.

import { execFile } from "node:child_process";
import type { PullState } from "./contract.ts";

/** Where `gh` may be: an app started from the desktop has none of the shell's PATH. */
const PLACES = ["gh", "/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/home/linuxbrew/.linuxbrew/bin/gh"];

const FIELDS = "state,isDraft,title,statusCheckRollup";
const TIMEOUT_MS = 15_000;
const TITLE_MAX = 300;

/** What `gh pr view` answers of what is asked: untrusted, each field checked as it is read. */
type Answer = {
	readonly state?: unknown;
	readonly isDraft?: unknown;
	readonly title?: unknown;
	readonly statusCheckRollup?: unknown;
};

/** The state of the pull request at `url` (one `PullUrl` takes), or `unknown`. */
async function readPull(url: string): Promise<PullState> {
	for (const program of PLACES) {
		const answer = await run(program, ["pr", "view", url, "--json", FIELDS]);
		if (answer.kind === "answered") return pullState(answer.text);
		if (answer.kind === "failed") return UNKNOWN;
	}
	return UNKNOWN;
}

/** How many are asked for at once: each is a program started and a request to GitHub. */
const AT_ONCE = 6;

/** The states of the pull requests at `urls`. */
export async function readPulls(urls: readonly string[]): Promise<ReadonlyMap<string, PullState>> {
	const left = [...urls];
	const read = new Map<string, PullState>();
	const next = async () => {
		for (let url = left.shift(); url !== undefined; url = left.shift()) read.set(url, await readPull(url));
	};
	await Promise.all(Array.from({ length: Math.min(AT_ONCE, urls.length) }, next));
	return read;
}

const UNKNOWN: PullState = { state: "unknown", checks: "none", title: "" };

/** `gh`'s answer as a state. */
export function pullState(text: string): PullState {
	let answer: Answer;
	try {
		answer = JSON.parse(text) as Answer;
	} catch {
		return UNKNOWN;
	}
	const { state, isDraft, title, statusCheckRollup } = answer;
	return {
		state:
			state === "MERGED"
				? "merged"
				: state === "CLOSED"
					? "closed"
					: state !== "OPEN"
						? "unknown"
						: isDraft === true
							? "draft"
							: "open",
		checks: checksOf(Array.isArray(statusCheckRollup) ? statusCheckRollup : []),
		title: typeof title === "string" ? title.slice(0, TITLE_MAX) : "",
	};
}

const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED"]);
const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED", "CANCELLED", "STALE"]);

/** A check run ends with a conclusion; a commit status has a state alone. One failure is a failure. */
function checksOf(checks: readonly { readonly conclusion?: unknown; readonly state?: unknown }[]): PullState["checks"] {
	const ends = checks.map(({ conclusion, state }) => String(conclusion || state || ""));
	if (ends.length === 0) return "none";
	if (ends.some((end) => FAILED.has(end))) return "failed";
	return ends.every((end) => PASSED.has(end)) ? "passed" : "running";
}

type Run = { readonly kind: "answered"; readonly text: string } | { readonly kind: "missing" | "failed" };

function run(program: string, args: readonly string[]): Promise<Run> {
	return new Promise((done) => {
		execFile(program, [...args], { timeout: TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
			if (error === null) done({ kind: "answered", text: stdout });
			else done({ kind: error.code === "ENOENT" ? "missing" : "failed" });
		});
	});
}
