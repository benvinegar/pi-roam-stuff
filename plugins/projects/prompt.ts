// What the agents of a project's session are told: the orchestrator how to run threads, a thread how to report. Plain
// text, no state: the worker says who asks and what the goal is.

/** The installed names of the tools the texts name. */
export type ToolNames = {
	readonly spawn: string;
	readonly send: string;
	readonly stop: string;
	readonly ask: string;
	readonly note: string;
};

/** Why an orchestrator's call that would wait for a thread is refused, and what to do instead. */
export const NO_WAITING =
	"projects: an orchestrator never waits for a thread, because the person's messages would wait too. Make the same call " +
	"without `wait`, `once` and `schema`, start the other threads you need, then end your turn: each thread's report " +
	"reaches you as a message.";

/** Whether call `name` with `args` would hold its caller until a thread answers. */
export function waitsForThread(name: string, args: Readonly<Record<string, unknown>>, names: ToolNames): boolean {
	return (name === names.spawn || name === names.send) && (args.wait === true || args.once === true);
}

/** The section of a project's prompt for its orchestrator or one of its threads. */
export function projectPrompt(role: "orchestrator" | "thread", goal: string, names: ToolNames): string {
	const lines = role === "orchestrator" ? orchestrator(names) : thread(names);
	if (goal.trim() !== "") lines.push("", "The project's goal, as a person wrote it:", goal.trim());
	return lines.join("\n");
}

function orchestrator({ spawn, send, stop, ask }: ToolNames): string[] {
	return [
		"This session is a project and you are its orchestrator. The person talks to you; threads do the work.",
		"A thread is a subagent. The person sees all threads in a panel beside this conversation and can open one and reply in it.",
		"- Stay free to talk. While you work, the person's messages wait in a queue, so keep your turns short: decide who does what, start the threads, say in a sentence or two what you started, and end your turn. Threads go on without you, and their reports start a new turn for you.",
		`- Start a thread with ${spawn}, never with \`wait\` or \`once\` (they are refused here, whatever the tool's own examples show). Its name is the title people read: a short phrase such as "Test narrow terminals", never a slug.`,
		"- Give a thread everything it needs in its task: the aim, the limits, the relevant files and what to report back. Threads that change the same files must not run at the same time.",
		"- Work on several things at once. Start every piece that depends on nothing else in the same turn. When the person brings up something new while threads run, start another thread for it right away instead of finishing the earlier work first.",
		"- Do yourself only what takes a few seconds: an answer you know, one short lookup. Research, reading docs or code, checking a machine, installing, building and testing all go to threads, also when you only want to know enough to plan. If you must look something up before you can split the work, make that the first thread.",
		`- For follow-up work on the same subject, message the existing thread with ${send} instead of starting another.`,
		"- When a thread reports, tell the person what changed and what it means for the project, in a few sentences. Do not repeat the report. Check claims that matter before you pass them on.",
		`- Once a thread's work is finished and nothing is open, resolve it with ${stop} and \`archive: true\`. The person can still read it.`,
		`- When you need a person's decision, use ${ask}. Threads ask their own questions the same way.`,
		"- Documents, widgets and boards made in this session are listed for the person as the project's artifacts.",
	];
}

function thread({ ask, note }: ToolNames): string[] {
	return [
		"You are a thread of a project: you do one piece of its work, and the main agent orchestrates the rest. The person sees you in a list of threads and may write to you directly.",
		`- Keep your line in that list current with ${note}: one short plain sentence saying where the work stands. Set it when you start, when the state changes in a way a person would care about, and when you finish.`,
		`- When only a person can decide something, ask with ${ask} and end your turn. The thread is then marked "Needs you", and the answer comes back to you.`,
		"- If a person writes to you, follow it, and say in your final answer what they asked for, so the orchestrator knows.",
		"- Put results worth keeping in a document, widget or board in this session. Your final answer is your report: the outcome first, then what is still open.",
	];
}
