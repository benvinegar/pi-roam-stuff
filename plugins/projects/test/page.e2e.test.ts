// The whole plugin in the real app, in a browser, with real workers and a scripted model: a person makes a project in
// the sidebar and gives the orchestrator a task; its thread shows in the panel as needing them; they open it, resolve
// it, and take the project off the sidebar's list.
// `PROJECTS_SHOTS=<folder>` keeps a screenshot of each step.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, Workspace } from "@earendil-works/pi-roam/v1";
import {
	callAnswer,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { pluginCopy } from "./plugin-copy.ts";

let copy: Awaited<ReturnType<typeof pluginCopy>>;
let page: OpenedPage;
beforeEach(async () => {
	copy = await pluginCopy();
	page = await openPage(
		{
			plugins: [copy.dir, TEST_MODEL_PROVIDER],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: "each case builds its own copy",
		},
		context,
	);
});
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		await copy?.remove();
	}
});

const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder !== undefined) await page.browser.screenshot(`${folder}/${name}.png`);
};

it("runs a project from its first message to a resolved thread", async () => {
	const { server, browser } = page;
	const pi = await server.host.root(
		async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
		context,
	);
	// Each conversation takes the script from its start: the orchestrator spawns; the thread's own spawn is refused
	// (only the main agent may), and both then write a note and ask.
	await testModelProvider(
		server,
		{
			workspace: pi,
			by: page.as,
			script: [
				callAnswer("codemode", {
					code: 'const task = "Send comments to the agent."; let name = "It waited"; try { await tools.pi__subagents__tools__spawn({ name, task, once: true }); } catch (error) { if (String(error).includes("never waits")) name = "Export comments"; } return await tools.pi__subagents__tools__spawn({ name, task });',
				}),
				callAnswer("codemode", {
					code: 'await tools.benv__projects__project__note({ line: "The export works" }); return await tools.pi__things__workspace__ask({ question: "Should resolved comments be sent too?", choices: ["Yes", "No"] });',
				}),
				"The export works. I need one decision.",
				"I started a thread for the export.",
				"Thanks.",
			],
		},
		context,
	);
	await page.open(`/w/${pi}?app=pi.coding.app`);
	await browser.settled("[data-projects-new]");
	await shot("1-sidebar");
	await browser.click("[data-projects-new]");
	await browser.settled('input[aria-label="Project name"]');
	await browser.type('input[aria-label="Project name"]', "Hunk comments");
	await shot("2-new-project");
	await browser.click('[data-sheet-frame] button[type="submit"]');
	await browser.settled("[data-projects-panel]");
	await browser.settled("[data-projects-row]");
	await shot("3-empty-project");
	await browser.type('[data-coding-session] [contenteditable="true"]', "Let people comment on a line.");
	await browser.enter();
	await browser.settled('[data-projects-group="needs"] [data-projects-thread]');
	// Not `settled`: the dot takes no pointer, the row under it does.
	await browser.wait(`document.querySelector('[data-projects-row] [aria-label="Needs you"]')?.checkVisibility()`);
	assert.match(await browser.text('[data-projects-group="needs"]'), /Should resolved comments be sent too\?/);
	assert.match(await browser.text("[data-projects-thread]"), /Export comments/, "a waiting spawn was refused");
	await shot("4-needs-you");
	await browser.click("[data-projects-thread]");
	await browser.settled("[data-projects-thread-view] [contenteditable='true']");
	await shot("5-thread");
	await browser.click('[data-projects-thread-view] [aria-label="Back to threads"]');
	await browser.settled("[data-projects-thread]");
	// The project shows once: the tree below leaves out what the section lists.
	await browser.wait("document.querySelector('[data-coding-places] [data-coding-item]') !== null");
	await browser.wait("!document.querySelector('[data-coding-places] [data-coding-item]').checkVisibility()");
	// The goal is the project's: typed in Context, there again after a reload.
	await browser.click('[data-projects-panel] [aria-pressed="false"]');
	await browser.settled("[data-projects-goal]");
	await browser.type("[data-projects-goal]", "Ship inline comments");
	await browser.click('[data-projects-panel] [aria-pressed="false"]');
	await browser.settled("[data-projects-thread]");
	await browser.reload();
	await browser.settled("[data-projects-thread]");
	await browser.click('[data-projects-panel] [aria-pressed="false"]');
	await browser.wait("document.querySelector('[data-projects-goal]')?.value === 'Ship inline comments'");
	await shot("6-context");
	await browser.click('[data-projects-panel] [aria-pressed="false"]');
	await browser.settled("[data-projects-thread]");
	// Resolved from the thread itself: it leaves the open groups and the question stops marking the project.
	await browser.click("[data-projects-thread]");
	await browser.settled("[data-projects-resolve]");
	await browser.click("[data-projects-resolve]");
	await browser.wait("document.querySelector('[data-projects-resolve]')?.textContent === 'Reopen'");
	await browser.click('[data-projects-thread-view] [aria-label="Back to threads"]');
	await browser.settled('[data-projects-group="resolved"]');
	await shot("7-resolved");
	// Off the list, the session is an ordinary one in the tree again.
	await browser.click("[data-projects-row] [data-coding-more]");
	await browser.settled('[role="menu"]');
	await browser.evaluate(
		"[...document.querySelectorAll('[role=\"menuitem\"]')].find((e) => e.textContent.includes('Remove from Projects')).setAttribute('data-test-remove', '')",
	);
	await browser.click("[data-test-remove]");
	await browser.wait("document.querySelector('[data-projects-row]') === null");
	await browser.wait("document.querySelector('[data-coding-places] [data-coding-item]').checkVisibility()");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});
