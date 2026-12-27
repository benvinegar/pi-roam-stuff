// A dashboard sits in the window as a session's own screen does: the same outer edges, tab row and gap between panes,
// and no surface inside another. Compared with the very session behind it, at several sizes.
// `DASHBOARDS_BESIDE` adds other plugins, such as a look; `DASHBOARDS_SHOTS=<folder>` keeps both screens of each size.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, Workspace } from "@earendil-works/pi-roam/v1";
import {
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

/** What the eye compares: the outermost pane edges, where the tabs stand, the gap between panes, surfaces in surfaces. */
type Edges = {
	readonly left: number;
	readonly right: number;
	readonly top: number;
	readonly bottom: number;
	readonly tabTop: number;
	readonly tabHeight: number;
	readonly gap: number;
	readonly corner: string;
	readonly nested: number;
};

const EDGES = `(() => {
	const seen = (selector) => [...document.querySelectorAll('main ' + selector)].filter((e) => e.checkVisibility());
	const round = (n) => Math.round(n * 10) / 10;
	const bodies = seen('[data-pane-body]').map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
	const tab = seen('[data-pane-tab]')[0].getBoundingClientRect();
	const lifted = seen('*').filter((e) => getComputedStyle(e).boxShadow !== 'none' && e.clientWidth > 250 && e.clientHeight > 300);
	return {
		left: round(bodies[0].left), right: round(bodies.at(-1).right), top: round(bodies[0].top), bottom: round(bodies[0].bottom),
		tabTop: round(tab.top), tabHeight: round(tab.height),
		gap: bodies.length < 2 ? 0 : round(bodies[1].left - bodies[0].right),
		corner: getComputedStyle(seen('[data-pane-body]')[0]).borderRadius,
		nested: lifted.filter((e) => lifted.some((other) => other !== e && other.contains(e))).length,
	};
})()`;

it("has a session's own edges at every size", async () => {
	const { server, browser } = page;
	const pi = await server.host.root(
		async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
		context,
	);
	await testModelProvider(server, { workspace: pi, by: page.as, script: ["Hello."] }, context);
	const shot = async (name: string) => {
		const folder = process.env.DASHBOARDS_SHOTS;
		await browser.evaluate("new Promise((done) => setTimeout(done, 500))");
		if (folder !== undefined) await browser.screenshot(`${folder}/${name}.png`);
	};
	const edges = async (name: string) => {
		await browser.settled("main [data-pane-body]");
		await shot(name);
		const found = (await browser.evaluate(EDGES)) as Edges;
		if (process.env.DASHBOARDS_SHOTS !== undefined) console.log(name, JSON.stringify(found));
		return found;
	};
	const same = (dashboard: Edges, session: Edges, name: string) => {
		assert.deepEqual(dashboard, session, name);
		assert.equal(dashboard.nested, 0, `${name}: one level of surface`);
	};
	const sizes = { normal: DESKTOP, large: { width: 1760, height: 1400, phone: false } } as const;
	await page.open(`/w/${pi}?app=pi.coding.app`);
	await browser.click("[data-dashboards-new]");
	await browser.settled('[data-dashboards-dashboard="empty"]');
	const dashboard = (await browser.evaluate("location.pathname + location.search")) as string;
	const session = dashboard.replace(/\/t\/[^?]+/, "");
	const beside: Record<string, Edges> = {};
	const strict = process.env.DASHBOARDS_MEASURE === undefined;
	for (const [name, size] of Object.entries(sizes)) {
		await browser.size(size);
		beside[name] = await edges(`dashboard-${name}`);
	}
	await page.open(session);
	await browser.settled("[data-coding-session] [data-composer]");
	const alone: Record<string, Edges> = {};
	for (const [name, size] of Object.entries(sizes)) {
		await browser.size(size);
		alone[name] = await edges(`session-alone-${name}`);
	}
	await browser.click("[data-coding-add]");
	await browser.settled("[data-coding-add-menu]");
	await browser.click('[data-coding-add-item="pi.files.pane"]');
	await browser.settled('[data-pane-tab="side:pi.files.pane"]');
	for (const [name, size] of Object.entries(sizes)) {
		await browser.size(size);
		const own = await edges(`session-${name}`);
		if (strict) same(beside[name]!, own, name);
	}
	await browser.size(PHONE);
	await browser.settled("[data-coding-strip]");
	const strip =
		"(() => { const { left, right, top, height } = document.querySelector('main [data-coding-strip]').getBoundingClientRect(); return [left, right, top, height].map(Math.round); })()";
	const composer =
		"(() => { const found = [...document.querySelectorAll('main [data-composer-field]')].find((e) => e.checkVisibility()).getBoundingClientRect(); return [found.left, found.right, found.bottom].map(Math.round); })()";
	await browser.click('[data-coding-chip="transcript"] [role="tab"]');
	await browser.wait("[...document.querySelectorAll('main [data-composer-field]')].some((e) => e.checkVisibility())");
	await shot("session-phone");
	const phone = [await browser.evaluate(strip), await browser.evaluate(composer)];
	await page.open(dashboard);
	await browser.settled("[data-coding-strip]");
	await browser.wait("[...document.querySelectorAll('main [data-composer-field]')].some((e) => e.checkVisibility())");
	await shot("dashboard-phone");
	const own = [await browser.evaluate(strip), await browser.evaluate(composer)];
	if (process.env.DASHBOARDS_SHOTS !== undefined)
		console.log("phone", JSON.stringify({ session: phone, dashboard: own }));
	if (strict) assert.deepEqual(own, phone, "a phone's strip and composer");
	// The panel hidden, a dashboard is one pane, as a session with its chat alone. That needs something to show.
	await browser.size(DESKTOP);
	await server.host.root(
		async (ctx) => {
			const place = await ctx.get(Workspace, {
				workspace: new URL(session, "http://pi").pathname.split("/")[3] as typeof pi,
			});
			await place.makeThing!(
				{ kind: "pi.markdown-documents.document", name: "Notes", input: { markdown: "# Notes" } } as Parameters<
					NonNullable<typeof place.makeThing>
				>[0],
				ctx,
			);
		},
		context,
		{ principal: page.as },
	);
	await browser.settled('[data-dashboards-dashboard="ready"]');
	await browser.click("[data-dashboards-toggle]");
	await browser.wait("document.querySelector('[data-dashboards-form=\"alone\"]') !== null");
	for (const [name, size] of Object.entries(sizes)) {
		await browser.size(size);
		const hidden = await edges(`dashboard-hidden-${name}`);
		if (strict) same(hidden, alone[name]!, `hidden, ${name}`);
	}
	// It follows the sidebar.
	await browser.size(DESKTOP);
	await browser.settled("main [data-pane-body]");
	const { left } = (await browser.evaluate(EDGES)) as Edges;
	await browser.click('[data-coding-sidebar] [aria-expanded="true"]:is([aria-label*="ollapse"], [aria-label*="ide"])');
	await browser.wait(`(${EDGES}).left < ${left - 100}`);
	const main = await browser.evaluate("document.querySelector('[data-coding-app] main').getBoundingClientRect().left");
	const filled = await browser.evaluate(
		"document.querySelector('[data-dashboards-panel]').getBoundingClientRect().left",
	);
	if (strict) assert.equal(filled, main);
	assert.deepEqual(browser.errors, []);
});
