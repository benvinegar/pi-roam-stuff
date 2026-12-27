// The whole plugin in the real app, in a browser, with real workers and a scripted model: a person makes a dashboard
// in the sidebar and asks for it, its agent names it and shows a widget there, tabs open beside the chat and
// are there after a reload, the panel is hidden and brought back; a second dashboard shows the first one's widget; it is renamed and archived; a phone has one row of tabs.
// `DASHBOARDS_SHOTS=<folder>` keeps a screenshot of each step.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, Workspace } from "@earendil-works/pi-roam/v1";
import {
	callAnswer,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { knownConflicts } from "./card-conflicts.ts";
import { pluginCopy } from "./plugin-copy.ts";

let copy: Awaited<ReturnType<typeof pluginCopy>>;
let page: OpenedPage;

beforeEach(async () => {
	copy = await pluginCopy();
	page = await openPage(
		{
			// `DASHBOARDS_BESIDE`: another plugin's folder, to see both sections (the projects plugin's below this one's).
			plugins: [copy.dir, ...(process.env.DASHBOARDS_BESIDE?.split(":").filter(Boolean) ?? []), TEST_MODEL_PROVIDER],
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
	}
});

const shot = async (name: string) => {
	const folder = process.env.DASHBOARDS_SHOTS;
	if (folder === undefined) return;
	await page.browser.evaluate("new Promise((done) => setTimeout(done, 800))");
	await page.browser.screenshot(`${folder}/${name}.png`);
};

const WIDGET = `<!doctype html><meta name="viewport" content="width=device-width"><style>
:root{color-scheme:light dark}body{margin:0;font:14px system-ui}main{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
section{border:1px solid #8884;border-radius:12px;padding:14px}b{display:block;font-size:26px;margin-top:4px}small{opacity:.65}
.wide{grid-column:1/-1}.bars{display:flex;align-items:end;gap:6px;height:170px;margin-top:12px}.bars i{flex:1;background:#4f8df7;border-radius:4px 4px 0 0}
</style><main><section><small>Revenue</small><b>$48,210</b></section><section><small>New accounts</small><b>126</b></section>
<section><small>Churn</small><b>1.8%</b></section><section class="wide"><small>Revenue by week (sample data)</small><div class="bars">${[
	40, 52, 47, 61, 58, 70, 66, 82, 77, 90, 86, 100,
]
	.map((height) => `<i style="height:${height}%"></i>`)
	.join("")}</div></section></main>`;

it("makes a dashboard, shows what its agent makes, and keeps the list", async () => {
	const { server, browser } = page;
	const pi = await server.host.root(
		async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
		context,
	);
	await testModelProvider(
		server,
		{
			workspace: pi,
			by: page.as,
			script: [
				callAnswer("codemode", {
					code: `await tools.pi__sessions__session__configure({ name: "Sales" }); const { widget } = await tools.pi__html_widgets__widget__make({ name: "Weekly revenue", html: ${JSON.stringify(WIDGET)} }); await tools.benv__dashboards__dashboard__show({ artifact: widget }); return 1;`,
				}),
				"Your sales dashboard is up, with sample data for now. Where should the real numbers come from?",
				callAnswer("codemode", {
					code: 'const { document } = await tools.pi__markdown_documents__document__make({ name: "Revenue notes", markdown: "# Revenue notes" }); await tools.pi__things__workspace__open({ thing: document }); await tools.bash({ command: "echo hello > plan.txt" }); await tools.pi__terminals__tools__open({ name: "Build" }); return 1;',
				}),
				"I opened my notes in a tab.",
			],
		},
		context,
	);
	const names =
		"[...document.querySelectorAll('[data-dashboards-row] [data-coding-row-name]')].map((e) => e.textContent).join()";
	const state = (kind: string) => `[data-dashboards-dashboard="${kind}"]`;
	const composer = '[data-dashboards-chat] [data-composer] [contenteditable="true"]';
	await page.open(`/w/${pi}?app=pi.coding.app`);
	await browser.settled("[data-dashboards-new]:not(:disabled)");
	// +: a new dashboard, open and empty, its composer ready to type in.
	await browser.click("[data-dashboards-new]");
	await browser.settled(state("empty"));
	await browser.settled("[data-dashboards-invitation]");
	await browser.settled(composer);
	await browser.wait(`${names} === 'New dashboard'`);
	await browser.wait(`document.activeElement === document.querySelector('${composer}')`);
	await shot("1-empty");
	// Its row is the one selected, and it is nowhere in the tree.
	await browser.wait("document.querySelector('[data-dashboards-row] a[aria-current]') !== null");
	await browser.wait("document.querySelector('[data-coding-places] [data-coding-item]') !== null");
	assert.equal(
		await browser.evaluate("document.querySelector('[data-coding-places] [data-coding-item]').checkVisibility()"),
		false,
	);
	await browser.type(composer, "Show my revenue, new accounts and churn.");
	await browser.enter();
	// What the agent shows is large, the conversation beside it.
	await browser.settled(`${state("ready")} iframe`);
	await browser.wait(`${names} === 'Sales'`);
	await browser.wait("document.querySelector('[data-dashboards-chat]').textContent.includes('sample data for now')");
	const box = (selector: string) =>
		browser.evaluate(
			`(() => { const { left, right, width, height } = document.querySelector('${selector}').getBoundingClientRect(); return { left, right, width, height }; })()`,
		) as Promise<{ left: number; right: number; width: number; height: number }>;
	const artifact = await box("[data-dashboards-artifact]");
	const chat = await box("[data-dashboards-chat]");
	assert.ok(artifact.right <= chat.left && artifact.width > chat.width, "the artifact is the main part");
	assert.ok((await box("[data-dashboards-artifact] iframe")).height > 400, "at its full height");
	await shot("2-dashboard");
	// + adds tabs beside the chat, from everything registered for sessions, never a split.
	const tabs = "[...document.querySelectorAll('[data-dashboards-panel] [data-pane-tabs]')].at(-1)";
	const tabNames = `[...${tabs}.querySelectorAll('[data-pane-tab]')].map((e) => e.textContent.trim()).join()`;
	const bands =
		"[...document.querySelectorAll('[data-dashboards-panel] [data-pane-tabs]')].filter((e) => e.checkVisibility()).length";
	const add = async (selector: string) => {
		await browser.click("[data-dashboards-add]");
		await browser.settled("[data-dashboards-add-menu]");
		await browser.click(selector);
	};
	assert.equal(await browser.evaluate(tabNames), "Chat");
	await browser.click("[data-dashboards-add]");
	await browser.settled("[data-dashboards-add-menu]");
	await shot("3-add-menu");
	await browser.click('[data-dashboards-add-part="pi.files.pane"]');
	await browser.wait(`${tabNames} === 'Chat,Files'`);
	await add('[data-dashboards-add-part="pi.terminals.pane"]');
	await browser.wait(`${tabNames} === 'Chat,Files,Terminals'`);
	assert.equal(await browser.evaluate(bands), 2, "the dashboard's and the panel's");
	const press = async (name: string) => {
		await browser.evaluate(
			`(() => { document.querySelectorAll('[data-test-tab]').forEach((e) => e.removeAttribute('data-test-tab')); [...document.querySelectorAll('[data-dashboards-panel] [data-pane-tab], [data-dashboards-panel] [data-coding-chip]')].find((e) => e.textContent.trim().startsWith('${name}')).setAttribute('data-test-tab', ''); })()`,
		);
		await browser.click("[data-test-tab]");
	};
	// What the agent opens is a tab behind the chat, marked new.
	await press("Chat");
	await browser.settled(composer);
	await browser.type(composer, "Show me your notes.");
	await browser.enter();
	await browser.wait(`${tabNames}.includes('Revenue notes')`);
	await browser.settled(composer);
	await browser.wait("document.querySelector('[data-dashboards-chat]').textContent.includes('I opened my notes')");
	await shot("4-tabs");
	// Tabs are there again after a reload, and close.
	await browser.reload();
	await browser.settled(`${state("ready")} iframe`);
	await browser.wait(`${tabNames}.startsWith('Chat,Files,Terminals') && ${tabNames}.includes('Revenue notes')`);
	await press("Revenue notes");
	await browser.wait(
		"document.querySelector('[data-dashboards-panel]').textContent.includes('# Revenue') || [...document.querySelectorAll('[data-dashboards-panel] h1')].some((e) => e.textContent === 'Revenue notes')",
	);
	await shot("5-document-tab");
	await browser.evaluate(`${tabs}.querySelector('[data-pane-close^="thing:"]').click()`);
	await browser.wait(`${tabNames} === 'Chat,Files,Terminals'`);
	assert.equal(await browser.evaluate(`${tabs}.querySelector('[data-pane-close="chat"]')`), null, "the chat stays");
	await press("Files");
	// A file opened from the Files tab is a tab of its own.
	await browser.wait(
		"[...document.querySelectorAll('[data-dashboards-panel] [role=\"treeitem\"], [data-dashboards-panel] button, [data-dashboards-panel] a')].some((e) => e.textContent.trim().startsWith('plan.txt') && e.checkVisibility())",
	);
	await browser.evaluate(
		"[...document.querySelectorAll('[data-dashboards-panel] [role=\"treeitem\"], [data-dashboards-panel] button, [data-dashboards-panel] a')].find((e) => e.textContent.trim().startsWith('plan.txt') && e.checkVisibility()).click()",
	);
	await browser.wait(`${tabNames}.includes('plan.txt')`);
	assert.equal(await browser.evaluate(bands), 2);
	await browser.wait(
		`(() => { const tab = ${tabs}.querySelector('[data-active]').getBoundingClientRect(), row = ${tabs}.getBoundingClientRect(); return tab.left >= row.left - 1 && tab.right <= row.right; })()`,
	);
	await shot("6-file-tab");
	await browser.evaluate(`${tabs}.querySelector('[data-pane-close^="side:"][data-pane-close*="plan.txt"]').click()`);
	await browser.wait(`!${tabNames}.includes('plan.txt')`);
	// Every pane other plugins offer opens, too.
	if (process.env.DASHBOARDS_BESIDE !== undefined) {
		for (const part of ["modem.hunk", "benv.projects"]) {
			if (!process.env.DASHBOARDS_BESIDE.includes(part.split(".")[1]!)) continue;
			await add(`[data-dashboards-add-part^="${part}."]`);
			await browser.wait(`${tabs}.querySelector('[data-pane-close^="side:${part}."]') !== null`);
			await shot(`6-${part}`);
			await browser.evaluate(`${tabs}.querySelector('[data-pane-close^="side:${part}."]').click()`);
		}
	}
	await press("Files");
	// The divider resizes the two, and stays.
	const before = (await box("[data-dashboards-artifact]")).width;
	await browser.evaluate(
		`(() => { const divider = document.querySelector('[data-dashboards-panel] [role="separator"]'); divider.focus(); for (let n = 0; n < 3; n++) divider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })); })()`,
	);
	await browser.wait(
		`document.querySelector('[data-dashboards-artifact]').getBoundingClientRect().width < ${before - 5}`,
	);
	await browser.reload();
	await browser.settled(`${state("ready")} iframe`);
	await browser.wait(
		`document.querySelector('[data-dashboards-artifact]').getBoundingClientRect().width < ${before - 5}`,
	);
	// Without the panel the artifact has the whole width, there again after a reload.
	await browser.click("[data-dashboards-toggle]");
	await browser.wait(`${bands} === 1`);
	assert.ok((await box("[data-dashboards-artifact]")).width > artifact.width);
	await browser.reload();
	await browser.settled(`${state("ready")} iframe`);
	await browser.wait(`${bands} === 1`);
	await shot("7-panel-hidden");
	await browser.click("[data-dashboards-toggle]");
	await browser.wait(`${bands} === 2`);
	await browser.wait(`${tabs}.querySelector('[aria-selected="true"]')?.textContent.trim() === 'Files'`);
	await press("Chat");
	await browser.settled(composer);
	// The session behind it is a press away; the dashboard's row leads back.
	const [, , , session, , thing] = ((await browser.evaluate("location.pathname")) as string).split("/");
	await browser.click("[data-dashboards-session]");
	await browser.settled("[data-coding-session]");
	// As a tab of that session it is the artifact alone, beside the session's own conversation.
	await page.open(`/w/${pi}/${session}/-/~thing/${thing}?app=pi.coding.app`);
	await browser.settled(`[data-coding-session] ${state("ready")} iframe`);
	assert.equal(await browser.evaluate("document.querySelector('[data-dashboards-chat]')"), null);
	await browser.click("[data-dashboards-row] a");
	await browser.settled(`${state("ready")} iframe`);
	// A second one shows what the first one has.
	await browser.click("[data-dashboards-new]");
	await browser.settled(state("empty"));
	await browser.click("[data-dashboards-pick]");
	await browser.settled('[data-dashboards-choice="Weekly revenue"]');
	await shot("8-pick");
	await browser.click('[data-dashboards-choice="Weekly revenue"]');
	await browser.settled(`${state("ready")} iframe`);
	await browser.wait(`${names} === 'New dashboard,Sales'`);
	// Renamed from its row's menu.
	const menu = async (row: number, item: string) => {
		await browser.evaluate(
			`(() => { const more = document.querySelectorAll('[data-dashboards-row]')[${row}].querySelector('[data-coding-more]'); document.querySelectorAll('[data-test-more]').forEach((e) => e.removeAttribute('data-test-more')); more.setAttribute('data-test-more', ''); })()`,
		);
		await browser.click("[data-test-more]");
		await browser.settled('[role="menu"]');
		await browser.evaluate(
			`[...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent.trim() === '${item}').setAttribute('data-test-item', '')`,
		);
		await browser.click("[data-test-item]");
	};
	await menu(0, "Rename");
	await browser.settled("[data-dashboards-row] input");
	await browser.evaluate(
		"(() => { const field = document.querySelector('[data-dashboards-row] input'); field.focus(); field.select(); document.execCommand('insertText', false, 'Uptime'); })()",
	);
	await browser.enter();
	await browser.wait(`${names} === 'Sales,Uptime'`);
	for (const name of ["Hiring", "Support queue"]) {
		await browser.click("[data-dashboards-new]");
		await browser.wait(`${names}.includes('New dashboard')`);
		await browser.settled(state("empty"));
		await menu(name === "Hiring" ? 0 : 1, "Rename");
		await browser.settled("[data-dashboards-row] input");
		await browser.evaluate(
			`(() => { const field = document.querySelector('[data-dashboards-row] input'); field.focus(); field.select(); document.execCommand('insertText', false, '${name}'); })()`,
		);
		await browser.enter();
		await browser.wait(`${names}.includes('${name}')`);
	}
	await browser.wait(`${names} === 'Hiring,Sales,Support queue,Uptime'`);
	if (process.env.DASHBOARDS_BESIDE !== undefined)
		assert.equal(
			await browser.evaluate(
				"document.querySelector('[data-dashboards-section]').getBoundingClientRect().bottom <= document.querySelector('[data-projects-section]').getBoundingClientRect().top",
			),
			true,
			"above Projects",
		);
	await browser.click("[data-dashboards-row]:nth-of-type(2) a");
	await browser.settled(`${state("ready")} iframe`);
	await shot("9-sidebar");
	// A main area too narrow for both shows one at a time.
	await browser.size({ width: 800, height: 700, phone: false });
	await browser.settled('[data-dashboards-switch="chat"]');
	assert.equal(await browser.evaluate(bands), 1);
	await browser.click('[data-dashboards-switch="chat"]');
	await browser.wait("document.querySelector('[data-dashboards-chat]') !== null");
	await shot("10-narrow");
	await browser.click('[data-dashboards-switch="dashboard"]');
	await browser.settled(`${state("ready")} iframe`);
	// On a phone the dashboard and the tabs are one row.
	await browser.size(PHONE);
	await browser.settled(`${state("ready")} iframe`);
	const chips =
		"[...document.querySelectorAll('[data-dashboards-panel] [data-coding-chip]')].map((e) => e.textContent.trim()).join()";
	assert.equal(await browser.evaluate(chips), "Dashboard,Chat,Files,Terminals");
	await browser.wait("document.querySelector('[data-coding-title]')?.textContent === 'Sales'");
	await shot("11-phone");
	await press("Chat");
	await browser.settled(composer);
	await shot("12-phone-chat");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await press("Files");
	await browser.wait("document.querySelector('[data-dashboards-pane=\"side:pi.files.pane\"]')?.checkVisibility()");
	await shot("12b-phone-files");
	await browser.size(DESKTOP);
	await browser.click("[data-dashboards-row]:nth-of-type(1) a");
	await browser.settled(state("empty"));
	await browser.size(PHONE);
	await browser.settled('[data-dashboards-pane="chat"] [data-dashboards-invitation]');
	await browser.settled(composer);
	await shot("13-phone-empty");
	await browser.size(DESKTOP);
	// Archived from its row's menu: off the list, and the page leaves it.
	await browser.settled("[data-dashboards-row]");
	await menu(0, "Archive");
	await browser.wait(`${names} === 'Sales,Support queue,Uptime'`);
	await browser.wait("document.querySelector('[data-dashboards-dashboard]') === null");
	// What it shows went with the dashboard it was made on: said, with the chat to ask for another.
	await menu(0, "Archive");
	await browser.wait(`${names} === 'Support queue,Uptime'`);
	await browser.click("[data-dashboards-row]:nth-of-type(2) a");
	await browser.settled(state("gone"));
	await browser.settled(composer);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});
