// Which thread a call of the subagent tools was about, from what the transcript keeps of the call. No page code.

import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";

/** The main agent's name in the subagent tools: a message to it is no work for a thread. */
const MAIN = "main";

/** A string field at its place in a call's JSON, which is kept cut when long. */
const NAMED = { name: /"name":"((?:[^"\\]|\\.)*)"/, to: /"to":"((?:[^"\\]|\\.)*)"/ };

/** The thread a start (`name`) or a message (`to`) names; none for the main agent, or where a cut call lost it. */
export function threadNamed({ args }: Pick<ItemCall, "args">, field: keyof typeof NAMED): string | undefined {
	const name = args.kind === "object" ? args.value[field] : unquoted(NAMED[field].exec(args.text)?.[1]);
	return typeof name === "string" && name !== "" && name !== MAIN ? name : undefined;
}

/** A piece of JSON's string as its words. */
function unquoted(piece: string | undefined): string | undefined {
	if (piece === undefined) return undefined;
	try {
		return JSON.parse(`"${piece}"`) as string;
	} catch {
		return piece;
	}
}

/** The conversation a start made: what the call says it acted on, else a running call's details. */
export function threadStarted({
	subject,
	details,
}: Pick<ItemCall, "subject" | "details">): ConversationKey | undefined {
	const kept =
		subject?.conversation ?? (details as { readonly conversation?: unknown } | null | undefined)?.conversation;
	// The subagent tools' own field, stored with the call.
	return typeof kept === "string" ? (kept as ConversationKey) : undefined;
}
