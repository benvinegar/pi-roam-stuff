// What a dashboard's agents are told: that the person looks at one artifact with this conversation beside it, and which.
// Plain text, no state.

import type { Artifact } from "./contract.ts";

/** The installed names of the tools the text names. */
export type ToolNames = {
	readonly show: string;
	readonly makeWidget: string;
	readonly makeDocument: string;
	readonly makeBoard: string;
	readonly configure: string;
};

/** The section of a dashboard's prompt: `name` is what it is called, `shown` what it shows, `here` its session. */
export function dashboardPrompt(name: string, shown: Artifact | null, here: string, names: ToolNames): string {
	return [
		`This session is a dashboard called "${name}". The person sees one artifact large, and this conversation in a panel beside it. You make that artifact and change it when they ask.`,
		shownWords(shown, here, names),
		`- Unless they ask for something else, a dashboard is an HTML widget (${names.makeWidget}). For text to read or edit make a document (${names.makeDocument}), for a sketch a board (${names.makeBoard}).`,
		"- What they say is about what is shown: change that artifact in place, as a new version, instead of making another one.",
		"- Use real data, and say on the dashboard when it was last read. If you can't get it, ask how, and never show made-up numbers as if they were real.",
		"- Make it fill the width it gets: from a phone (about 340 px) to a wide window.",
		`- While its name is generic, such as "New dashboard", give it a short one with ${names.configure} and \`name\`: people find it by that name in their sidebar.`,
		"- Keep your answers short. The person sees the result beside them, so don't describe it.",
	].join("\n");
}

function shownWords(shown: Artifact | null, here: string, { show }: ToolNames): string {
	if (shown === null)
		return `- It shows nothing yet. Once you have made its artifact, put it there with ${show}: nothing you make shows on the dashboard before that.`;
	const where =
		shown.workspace === here
			? "in this session"
			: `in another place, workspace ${shown.workspace}: if you may not change it, ask the person for access or offer a copy made here`;
	return `- It shows "${shown.name}" (thing ${shown.thing}, ${where}). ${show} puts another one in its place.`;
}
