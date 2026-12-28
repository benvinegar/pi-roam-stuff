// Every plugin of the repository in one Pi, in a browser: each loads beside the others, and the stylesheet plugins,
// which have no tests of their own, win over Pi's own values in light and dark.
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, Workspace } from "@earendil-works/pi-roam/v1";
import { DESKTOP, type OpenedPage, openPage, owner } from "@earendil-works/pi-roam/v1/testing";
import { knownConflicts } from "../plugins/projects/test/card-conflicts.ts";

const PLUGINS = fileURLToPath(new URL("../plugins", import.meta.url));
let copies: string;
let page: OpenedPage | undefined;

// Copies, for the reason in `plugins/projects/test/plugin-copy.ts`.
beforeEach(async () => {
	copies = await realpath(await mkdtemp(join(tmpdir(), "pi-roam-stuff-")));
	await cp(PLUGINS, copies, { recursive: true, filter: (path) => !["node_modules", "test"].includes(basename(path)) });
});
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		page = undefined;
		await rm(copies, { recursive: true, force: true });
	}
});

for (const colorScheme of ["light", "dark"] as const)
	it(`loads every plugin together, ${colorScheme}`, async () => {
		const names = await readdir(copies);
		page = await openPage(
			{
				plugins: names.map((name) => join(copies, name)),
				as: owner,
				viewport: DESKTOP,
				colorScheme,
				ownServer: "loads every plugin of the repository",
			},
			context,
		);
		const { browser, server } = page;
		await knownConflicts(browser);
		const root = (name: string) =>
			browser.evaluate(`getComputedStyle(document.documentElement).getPropertyValue("${name}").trim()`);

		const pi = await server.host.root(
			async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
			context,
			{ principal: page.as },
		);
		await page.open(`/w/${pi}?app=pi.coding.app`);
		await browser.settled("[data-dashboards-new]:not(:disabled)");
		await browser.settled("[data-projects-new]:not(:disabled)");
		assert.match(String(await root("--semantic-font-family-ui")), /^-apple-system,/);
		assert.match(String(await root("--semantic-font-family-code")), /^ui-monospace,/);
		assert.notEqual(await root("--cards-space-1"), "", "the Cards look is not on the page");
		for (const screen of ["settings", "inbox"]) {
			await page.open(`/w/${pi}/-/~${screen}?app=pi.coding.app`);
			await browser.wait("document.querySelector('[data-coding-app] main [data-coding-title-row] + *') !== null");
			assert.match(
				await browser.evaluate(
					"getComputedStyle(document.querySelector('[data-coding-app] main [data-coding-title-row]')).borderBlockEndColor",
				),
				/^rgba\(0, 0, 0, 0\)$/,
				`${screen}: a line over the card`,
			);
		}
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	});
