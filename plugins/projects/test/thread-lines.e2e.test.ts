// The threads' lines in a project's conversation, in the real app with real workers and scripted models: the
// orchestrator starts four threads, each of which comes to stand differently (done and given more work, waiting for a
// person, failed, at work without steps), and the person follows them from the conversation.
// `PROJECTS_SHOTS=<folder>` keeps a screenshot of each step; `PROJECTS_WITH=<folder>,…` adds plugins (another look).
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type KindName, PI_WORKSPACE, Workspace } from "@earendil-works/pi-roam/v1";
import {
	callAnswer,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
} from "@earendil-works/pi-roam/v1/testing";
import { knownConflicts } from "./card-conflicts.ts";
import { pluginCopy } from "./plugin-copy.ts";

let base: string;
let copy: Awaited<ReturnType<typeof pluginCopy>>;
let page: OpenedPage;

beforeEach(async () => {
	base = await realpath(await mkdtemp(join(tmpdir(), "pi-projects-lines-")));
	copy = await pluginCopy();
	page = await openPage(
		{
			plugins: [
				copy.dir,
				...(process.env.PROJECTS_WITH?.split(",") ?? []),
				await modelsByTask(join(base, "models")),
			],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: "each case builds its own copy",
		},
		context,
	);
	await knownConflicts(page.browser);
});
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		await copy?.remove();
		await rm(base, { recursive: true, force: true });
	}
});

const MODELS = "benv.test-models";

/**
 * Pi Roam's scripted models with a script for each conversation, by the first word of its first message when that ends
 * with a colon, else `main`; an answer `fail` is an error of the model's.
 */
async function modelsByTask(dir: string): Promise<string> {
	await cp(TEST_MODEL_PROVIDER, dir, { recursive: true });
	const change = async (name: string, from: string, to: string) => {
		const code = await readFile(join(dir, name), "utf8");
		assert.ok(code.includes(from), `${name} of the scripted models is another now`);
		await writeFile(
			join(dir, name),
			code.replace(from, () => to),
		);
	};
	await change("plugin.json", '"pi.test-model-provider"', `"${MODELS}", "version": "0.0.1"`);
	await change("contract.ts", 'plugin("pi.test-model-provider")', `plugin("${MODELS}")`);
	await change(
		"worker.ts",
		"faux.setResponses([",
		`const asked = JSON.stringify(context.messages.find(({ role }) => role === "user")?.content ?? "");
			const scripts = JSON.parse(script[0]!) as Record<string, string[]>;
			script.splice(0, script.length, ...(scripts[Object.keys(scripts).find((key) => asked.includes(key + ":")) ?? "main"] ?? []));
			if (script[Math.min(answered, script.length - 1)] === "fail") throw new Error("Out of credit");
			faux.setResponses([`,
	);
	return dir;
}

const NAMES = {
	clips: "Create the announcement clips",
	export: "Export review comments",
	narrow: "Check narrow terminals",
	notes: "Write the release notes for people who skipped a version",
};

/** A conversation's code: `until(sign)` holds it until the test gives the sign. */
const code = (body: string) =>
	callAnswer("codemode", {
		code: `const note = (args) => tools.benv__projects__project__note(args);
const until = (sign) => tools.bash({ command: "while [ ! -e ${base}/" + sign + " ]; do sleep 0.05; done" });
${body}`,
	});

const go = (...signs: string[]) => Promise.all(signs.map((sign) => writeFile(join(base, sign), "")));

const scripts = () => ({
	main: [
		code(`for (const [key, name] of Object.entries(${JSON.stringify(NAMES)}))
	await tools.pi__subagents__tools__spawn({ name, task: key + ": " + "Everything it needs to know. ".repeat(40) });`),
		"I started four threads: the clips, the export, narrow terminals and the release notes. I’ll tell you when there is something to look at.",
		"The check of narrow terminals stopped: the model is out of credit. The other three go on.",
		"The export needs a decision from you: should resolved comments be sent too?",
		code(
			`await tools.pi__subagents__tools__send({ to: ${JSON.stringify(NAMES.clips)}, message: "Make the second clip shorter." });`,
		),
		"The clips are ready. The second one runs long, so I asked for a shorter cut.",
		"The shorter clip and the release notes are both done.",
	],
	clips: [
		code(`await note({ line: "Drawing the first clip", steps: ["Pick the three moments", "Draw the clips", "Put music under them", "Check timing and loudness", "Share them for a look"], done: 1 });
await until("clips"); await note({ done: 2 });
await until("clips-end"); await note({ line: "Three clips are ready to watch", status: "ready", done: 5 });`),
		"Three clips are ready: topics, arcade and security alert.",
		code(`await note({ line: "Shortening the second clip", steps: ["Shorten the second clip", "Share it again"], done: 0 });
await until("all-end"); await note({ line: "The second clip is 12 seconds now", status: "ready", done: 2 });`),
		"The second clip is 12 seconds now.",
	],
	export: [
		code(`await note({ line: "Reading how comments are kept", steps: ["Read how comments are kept", "Write the export", "Test it on a real review"], done: 1 });
await until("ask");
return await tools.pi__things__workspace__ask({ question: "Should resolved comments be sent too?", choices: ["Yes", "No"] });`),
		"I need to know whether resolved comments are sent too.",
	],
	narrow: [
		code(`await note({ line: "Trying four widths", steps: ["Try four widths", "Fix what breaks"], done: 0 });
await until("fail");`),
		"fail",
	],
	notes: [
		code(`await until("notes"); await note({ line: "Collecting what changed since 0.5" });
await until("all-end");`),
		"The release notes are written.",
	],
});

const pause = (ms: number) => page.browser.evaluate(`new Promise((done) => setTimeout(done, ${ms}))`);
const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder === undefined) return;
	await pause(500);
	await page.browser.screenshot(`${folder}/${name}.png`);
};

const CARD = "document.querySelector('[data-projects-thread-card]')";
const lineOf = (name: string) => `[data-projects-line^="${name}"] button`;
/** The last line of a thread, by an attribute a selector finds. */
const mark = (name: string) =>
	page.browser.evaluate(
		`(() => { for (const e of document.querySelectorAll('[data-test]')) e.removeAttribute('data-test'); [...document.querySelectorAll(${JSON.stringify(lineOf(name))})].at(-1).setAttribute('data-test', ''); })()`,
	);
/** Moves the mouse onto what `selector` finds, or (none) off everything. */
const point = async (selector?: string) => {
	const at =
		selector === undefined
			? { x: 1, y: 1 }
			: await page.browser.evaluate<{ x: number; y: number }>(
					`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; })()`,
				);
	await page.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
};
/** Points at the last line of thread `name` and answers its card's words once `says` holds; points away again. */
const card = async (name: string, says: string, picture?: string): Promise<string> => {
	await point();
	await mark(name);
	await page.browser.evaluate("document.querySelector('[data-test]').scrollIntoView({ block: 'center' })");
	// An answer just written still moves the lines.
	await pause(700);
	await point("[data-test]");
	await page.browser.wait(`${CARD}?.textContent.includes(${JSON.stringify(says)})`);
	// Open for good: it doesn't go while the pointer rests.
	await pause(900);
	assert.equal(await page.browser.evaluate(`${CARD} !== null && getComputedStyle(${CARD}).opacity`), "1");
	if (picture !== undefined) await shot(picture);
	const words = await page.browser.evaluate<string>(`${CARD}.textContent`);
	await point();
	await page.browser.wait(`${CARD} === null`);
	return words;
};
const lines = () =>
	page.browser.evaluate<readonly string[]>(
		"[...document.querySelectorAll('[data-projects-line]')].map((e) => e.dataset.projectsLine)",
	);
const answered = (count: number) =>
	page.browser.wait(`document.querySelectorAll('[data-transcript-answer="final"]').length >= ${count}`);

/** Pi's own workspace, with the scripted models in it. */
const withModels = () =>
	page.server.host.root(
		async (ctx) => {
			const place = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
			const input = { script: [JSON.stringify(scripts())] };
			await place.makeThing!({ kind: `${MODELS}.faux` as KindName, name: "Faux", input }, ctx);
			return place.info.value.workspace;
		},
		context,
		{ principal: page.as },
	);

it("shows in the conversation what went to threads and how each stands", async () => {
	const { server, browser } = page;
	const pi = await withModels();
	await page.open(`/w/${pi}?app=pi.coding.app`);
	await browser.settled("[data-projects-new]");
	await browser.click("[data-projects-new]");
	await browser.settled('input[aria-label="Project name"]');
	await browser.type('input[aria-label="Project name"]', "Hunk launch");
	await browser.click('[data-sheet-frame] button[type="submit"]');
	await browser.settled("[data-projects-panel]");
	await browser.type(
		'[data-coding-session] [contenteditable="true"]',
		"Make clips for the launch, export the review comments, check narrow terminals and write the release notes.",
	);
	await browser.enter();

	// Four starts, a line each, over the reply; what works is named above the composer, not counted by Pi's chip.
	await answered(1);
	await browser.wait("document.querySelectorAll('[data-projects-line]').length === 4");
	assert.deepEqual(await lines(), Object.values(NAMES));
	assert.equal(
		await browser.evaluate("document.querySelector('[data-subagent-card]')"),
		null,
		"in place of Pi's card",
	);
	await browser.wait("document.querySelector('[data-projects-working=\"4\"]')?.checkVisibility()");
	assert.match(await browser.text("[data-projects-working-more]"), /2 more/);
	assert.doesNotMatch(
		await browser.evaluate(
			"getComputedStyle(document.querySelector('[data-projects-working-chip]')).backgroundColor",
		),
		/transparent|rgba|\//,
		"the conversation scrolls under it unseen",
	);
	assert.equal(await browser.evaluate("document.querySelector('[data-subagents-summary]')"), null);
	await shot("1-started");

	// Its steps as it gave them: one done, one now, three to come; no steps, nothing made up.
	const words = await card(NAMES.clips, "1 of 5 done", "2-card");
	assert.match(words, /Done: Pick the three moments.*Now: Draw the clips.*To come: Put music.*Working/);
	assert.doesNotMatch(words, /Drawing the first clip/, "the steps say it");
	assert.doesNotMatch(await card(NAMES.notes, "Working"), /Done|Now:|To come/);
	await go("notes", "clips");
	await card(NAMES.clips, "2 of 5 done");
	await card(NAMES.notes, "Collecting what changed since 0.5", "3-card-without-steps");

	// A failure and a question reach the conversation as lines over the replies they led to.
	await go("fail");
	await answered(2);
	await browser.wait("document.querySelector('[data-projects-report=\"failed\"]') !== null");
	assert.equal((await lines()).at(-1), NAMES.narrow);
	assert.match(await browser.text('[data-projects-report="failed"]'), / · failed$/);
	assert.match(await card(NAMES.narrow, "Failed", "4-card-failed"), /Try four widths/);
	await go("ask");
	await answered(3);
	assert.match(
		await card(NAMES.export, "Waiting on you", "5-card-needs-you"),
		/Should resolved comments be sent too\?/,
	);

	// A report, and more work for the same thread.
	await go("clips-end");
	await answered(4);
	assert.deepEqual((await lines()).slice(-2), [NAMES.clips, NAMES.clips]);
	assert.equal(
		await browser.evaluate(
			"[...document.querySelectorAll('[data-projects-report]')].some((e) => e.closest('[data-transcript-user]').querySelector('[data-transcript-agent-output]').checkVisibility())",
		),
		false,
		"the reply says it, the thread has it whole",
	);
	await card(NAMES.clips, "0 of 2 done");
	await shot("6-more-work");

	// The line above the composer has the same card.
	await point("[data-projects-working] button");
	await browser.wait(`${CARD}?.textContent.includes('0 of 2 done')`);
	await shot("6b-working-card");
	await point();
	await browser.wait(`${CARD} === null`);

	// The keyboard's focus shows the card, Escape closes it, and a press opens the thread in the panel.
	await mark(NAMES.clips);
	await browser.evaluate("document.querySelector('[data-test]').focus({ focusVisible: true })");
	await browser.wait(`${CARD}?.textContent.includes('0 of 2 done')`);
	assert.equal(await browser.evaluate("document.activeElement.hasAttribute('data-test')"), true, "the focus stays");
	await browser.evaluate(
		"document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))",
	);
	await browser.wait(`${CARD} === null`);
	await browser.click("[data-test]");
	await browser.settled("[data-projects-thread-view] [contenteditable='true']");
	assert.match(await browser.text("[data-projects-thread-view] h2"), /Create the announcement clips/);
	await shot("7-opened");

	// All there again after a reload, light too.
	const before = await lines();
	await browser.colorScheme("light");
	await browser.reload();
	await browser.wait(`document.querySelectorAll('[data-projects-line]').length === ${before.length}`);
	assert.deepEqual(await lines(), before);
	await browser.wait("document.querySelector('[data-projects-working=\"2\"]')?.checkVisibility()");
	await card(NAMES.clips, "0 of 2 done", "8-light");

	// A narrow window, the panel beside the conversation.
	await browser.size({ ...DESKTOP, width: 800 });
	await card(NAMES.clips, "0 of 2 done", "8b-narrow");
	assert.equal(
		await browser.evaluate(
			"(() => { const line = document.querySelector('[data-projects-working]'); return line.scrollWidth <= line.clientWidth && line.textContent.includes('+1 more'); })()",
		),
		true,
		"one name and a number where two don't fit",
	);

	// A phone: nothing wider than the screen, and a tap shows what pointing does, with a way in.
	await browser.size(PHONE);
	await browser.wait("document.querySelector('[data-projects-working=\"2\"]') !== null");
	await browser.evaluate(
		"[...document.querySelectorAll('[role=\"tab\"]')].find((e) => e.textContent.includes('Chat')).click()",
	);
	await browser.settled("[data-projects-working] button");
	await mark(NAMES.clips);
	await browser.evaluate("document.querySelector('[data-test]').scrollIntoView({ block: 'center' })");
	await shot("9-phone");
	await browser.click("[data-test]");
	await browser.wait(`${CARD}?.querySelector('[data-projects-open-thread]')?.checkVisibility()`);
	await shot("10-phone-card");
	assert.equal(
		await browser.evaluate(
			`${CARD}.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth`,
		),
		true,
	);
	await browser.click("[data-projects-open-thread]");
	await browser.settled("[data-projects-thread-view] [contenteditable='true']");
	await browser.size(DESKTOP);

	// Two reports at once; at rest Pi's own line is back.
	await go("all-end");
	await browser.wait("document.querySelector('[data-projects-working]') === null");
	await browser.wait("document.querySelector('[data-subagents-summary]') !== null");
	await browser.wait("document.body.textContent.includes('are both done')");
	await shot("11-at-rest");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("leaves a session that is no project as Pi draws it", async () => {
	const { server, browser } = page;
	const pi = await withModels();
	await page.open(`/w/${pi}?app=pi.coding.app`);
	await browser.settled('[contenteditable="true"]');
	await browser.type('[contenteditable="true"]', "Start four subagents.");
	await browser.enter();
	await answered(2);
	await browser.wait("document.querySelectorAll('[data-subagent-card]').length === 4");
	await browser.wait("document.querySelector('[data-transcript-sender=\"subagent\"]')?.checkVisibility()");
	await browser.wait("document.querySelector('[data-subagents-summary]')?.checkVisibility()");
	assert.deepEqual(await lines(), []);
	await shot("12-no-project");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});
