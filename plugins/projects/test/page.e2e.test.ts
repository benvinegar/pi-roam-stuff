// The whole plugin in the real app, in a browser, with real workers and a scripted model: a person makes a project in
// the sidebar and gives the orchestrator a task; its thread shows in the panel as needing them; they open it, resolve
// it, and take the project off the sidebar's list.
// `PROJECTS_SHOTS=<folder>` keeps a screenshot of each step.
import assert from "node:assert/strict";
import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	PI_WORKSPACE,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	callAnswer,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { type Place, ProjectKind } from "../contract.ts";
import { pluginCopy } from "./plugin-copy.ts";

let copy: Awaited<ReturnType<typeof pluginCopy>>;
let page: OpenedPage;

/** A `gh` that opens pull request 7 and says how each stands: from 20 on merged, else open with a failed check. */
const GH = `#!/bin/sh
if [ "$2" = create ]; then echo "https://github.com/acme/films/pull/7"; exit; fi
case "$3" in
*/pull/2?) echo '{"state":"MERGED","isDraft":false,"title":"Older work","statusCheckRollup":[]}' ;;
*) echo '{"state":"OPEN","isDraft":false,"title":"Export comments","headRefOid":"abc1234def","statusCheckRollup":[{"conclusion":"FAILURE"}]}' ;;
esac
`;

beforeEach(async () => {
	const bin = await mkdtemp(join(tmpdir(), "pi-projects-gh-"));
	await writeFile(join(bin, "gh"), GH);
	await chmod(join(bin, "gh"), 0o755);
	process.env.BENV_PROJECTS_WATCH_MS = "1500";
	process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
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
					code: 'const here = (await tools.bash({ command: "mkdir -p films outside && echo one > notes.md && echo two > films/cut.txt && pwd" })).output.trim(); await tools.benv__projects__project__add_files({ paths: [here + "/films/cut.txt"] }); await tools.benv__projects__project__remember({ line: "Films are 1080p" }); await tools.bash({ command: "git init -q repo && cd repo && git -c user.name=T -c user.email=t@t commit -qm one --allow-empty" }); const tree = await tools.benv__projects__project__make_worktree({ repo: here + "/repo", branch: "t" + Date.now() + Math.floor(Math.random() * 1e6) }); const now = (await tools.bash({ command: "pwd" })).output.trim(); await tools.benv__projects__project__remove_worktree({ folder: tree.folder }); const back = (await tools.bash({ command: "pwd" })).output.trim(); if (now === tree.folder && back.endsWith("/repo")) await tools.benv__projects__project__remember({ line: "A thread moved" }); await tools.pi__markdown_documents__document__make({ name: "Film studio", markdown: "# Films" }); const png = "iVBORw0KGgoAAAANSUhEUgAAAKAAAABkCAIAAACO1KzYAAABD0lEQVR42u3cMQ0AIAxFwapjwRpeWNCEjnro0KG5hP0n79aG+HeX3zqv/Oz27IbQgIUGLDRgwIDtArYL2C5gwEIDFhqw0IDtArYL2C5gwEIDFhqw0IABtwKLNXsXMGChAQsNGDBgu4DtArYLGLDQgIUGLDRgu4DtArYLGLDQgIUGLDRgwL3AYrmqFBqw0IABA7YL2C5gu4ABCw1YaMBCA7YL2C5gu4ABCw1YaMBCAwYM2K5/suy6qrQLGLDQgIUGLDRgu4DtArYLGLDQgIUGLDRgu4DtArYLGLDQgIUGLLR/siC5qrQL2C5gu4ABCw1YaMBCA7YL2C5gu4ABCw1YaMBCAwYM2C5gu4ABCz16NwETKTm39+H1IwAAAABJRU5ErkJggg=="; await tools.bash({ command: "echo " + png + " | base64 -d > frame.png; gh pr create --fill" }); await tools.benv__projects__project__add_files({ paths: [here + "/frame.png"] }); for (const n of [21, 22, 23]) await tools.benv__projects__project__note({ line: "The export works", status: "ready", pull_request: "https://github.com/acme/films/pull/" + n });  return await tools.pi__things__workspace__ask({ question: "Should resolved comments be sent too?", choices: ["Yes", "No"] });',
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
	// Ways to begin, gone once something was asked; the empty panel says what will show there.
	await browser.settled("[data-projects-no-threads]");
	await browser.settled("[data-projects-starters] button");
	assert.equal(
		await browser.evaluate(
			"document.querySelector('[data-projects-starters]').closest('[data-transcript]') !== null",
		),
		true,
		"in the conversation, not under the composer",
	);
	await shot("3a-ways-to-begin");
	await browser.click("[data-projects-starters] button:nth-of-type(3)");
	await browser.wait(
		"document.querySelector('[data-coding-session] [contenteditable=\"true\"]').textContent.includes('Help me plan')",
	);
	await shot("3b-starter");
	await browser.type('[data-coding-session] [contenteditable="true"]', "Let people comment on a line.");
	await browser.enter();
	await browser.settled('[data-projects-group="needs"] [data-projects-thread]');
	assert.equal(await browser.evaluate("document.querySelector('[data-projects-starters]')"), null);
	// Not `settled`: the dot takes no pointer, the row under it does.
	await browser.wait(`document.querySelector('[data-projects-row] [aria-label="Needs you"]')?.checkVisibility()`);
	assert.match(await browser.text('[data-projects-group="needs"]'), /Should resolved comments be sent too\?/);
	assert.match(await browser.text("[data-projects-thread]"), /Export comments/, "a waiting spawn was refused");
	// What it made: the pull request gh opened, those it named, its picture; and a dot, as nobody opened it yet.
	await browser.wait("document.querySelector('[data-projects-pull=\"open\"]')?.textContent.includes('#7')");
	await browser.wait("document.querySelector('[data-projects-pull=\"merged\"]')?.textContent.includes('3 merged')");
	await browser.wait("document.querySelector('[data-projects-outputs] [data-projects-thumbnail=\"drawn\"]') !== null");
	await browser.wait("document.querySelector('[data-projects-new-activity]') !== null");
	await browser.wait("document.querySelector('[data-projects-artifact]')?.textContent.includes('Film studio')");
	await browser.evaluate("new Promise((done) => setTimeout(done, 1200))");
	await shot("4-needs-you");
	await browser.click("[data-projects-thread]");
	await browser.settled("[data-projects-thread-view] [contenteditable='true']");
	await shot("5-thread");
	// The failed check of the pull request it opened reaches the thread by itself, once.
	const heard =
		"document.querySelector('[data-projects-thread-view]').textContent.split('Checks failed on your pull request').length - 1";
	await browser.wait(`${heard} > 0`);
	await browser.evaluate("new Promise((done) => setTimeout(done, 4000))");
	assert.equal(await browser.evaluate(heard), 1);
	await shot("5b-woken");
	await browser.click('[data-projects-thread-view] [aria-label="Back to threads"]');
	await browser.settled("[data-projects-thread]");
	await browser.wait("document.querySelector('[data-projects-new-activity]') === null");
	// The project shows once: the tree below leaves out what the section lists.
	await browser.wait("document.querySelector('[data-coding-places] [data-coding-item]') !== null");
	await browser.wait("!document.querySelector('[data-coding-places] [data-coding-item]').checkVisibility()");
	// Context: the instructions, there again after a reload; the project's folder, what an agent added and made.
	const toContext = async () => {
		await browser.click('[data-projects-panel] [aria-pressed="false"]');
		for (const text of ["instructions", "memory"])
			if (await browser.evaluate(`document.querySelector('[data-projects-text="${text}"]') === null`))
				await browser.click(`[data-projects-open="${text}"]`);
		await browser.settled('[data-projects-text="instructions"]');
	};
	const listed = (name: string, list = "files") =>
		`[...document.querySelectorAll('[data-projects-${list}] [data-projects-item]')].some((e) => e.textContent.includes(${JSON.stringify(name)}))`;
	await toContext();
	for (const name of ["films", "notes.md", "cut.txt", "Film studio"]) await browser.wait(listed(name));
	await browser.type('[data-projects-text="instructions"]', "Ship inline comments");
	// Saved by itself once the typing stops, the focus still in the field.
	await browser.evaluate("new Promise((done) => setTimeout(done, 1500))");
	// What an agent remembered, and a person's addition to it.
	const memory = "document.querySelector('[data-projects-text=\"memory\"]')";
	await browser.wait(`${memory}.value.includes('- Films are 1080p')`);
	await browser.wait(`${memory}.value.includes('- A thread moved')`);
	await browser.type("[data-projects-text='memory']", " and 24 fps");
	await browser.evaluate("new Promise((done) => setTimeout(done, 1500))");
	// A picture uploaded through the + menu's input gets a thumbnail.
	await browser.evaluate(`(async () => {
		const canvas = Object.assign(document.createElement("canvas"), { width: 300, height: 200 });
		const pen = canvas.getContext("2d");
		pen.fillStyle = "#4a90b8"; pen.fillRect(0, 0, 300, 200);
		pen.fillStyle = "#e8b04a"; pen.fillRect(100, 50, 100, 100);
		const blob = await new Promise((done) => canvas.toBlob(done));
		const data = new DataTransfer();
		data.items.add(new File([blob], "comparison.png", { type: "image/png" }));
		const input = document.querySelector("[data-projects-upload]");
		input.files = data.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
	})()`);
	await browser.wait(listed("comparison.png"));
	await browser.wait("document.querySelector('[data-projects-thumbnail=\"drawn\"]') !== null");
	// Pinned by its button, and by a drag onto the zone.
	await browser.evaluate(
		"[...document.querySelectorAll('[data-projects-pin=\"all\"]')].find((e) => e.getAttribute('aria-label') === 'Pin notes.md').click()",
	);
	await browser.wait(listed("notes.md", "pinned"));
	// The place to drop on shows only while something is dragged.
	assert.equal(await browser.evaluate("document.querySelector('[data-projects-drop]')"), null);
	await browser.evaluate(`(() => {
		window.dragged = new DataTransfer();
		const row = [...document.querySelectorAll("[data-projects-files] [data-projects-item]")].find((e) => e.textContent.includes("Film studio"));
		row.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: window.dragged }));
		row.dispatchEvent(new DragEvent("dragenter", { bubbles: true, dataTransfer: window.dragged }));
	})()`);
	await browser.settled("[data-projects-drop]");
	await browser.evaluate(
		"document.querySelector('[data-projects-drop]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.dragged }))",
	);
	await browser.wait(listed("Film studio", "pinned"));
	await shot("6-context");
	// Folded, each text is a line that says how it starts.
	await browser.click('[data-projects-open="instructions"]');
	await browser.click('[data-projects-open="memory"]');
	await browser.wait(
		"document.querySelector('[data-projects-open=\"instructions\"]').textContent.includes('Ship inline comments')",
	);
	await shot("6b-folded");
	await browser.reload();
	await browser.settled('[data-projects-open="instructions"]');
	await browser.click('[data-projects-open="instructions"]');
	await browser.click('[data-projects-open="memory"]');
	await browser.wait(
		"document.querySelector('[data-projects-text=\"instructions\"]').value === 'Ship inline comments'",
	);
	await browser.wait(`${memory}.value.includes('24 fps')`);
	await browser.wait(listed("comparison.png"));
	await browser.wait(listed("notes.md", "pinned"));
	// Taken off the project again; what is in the folder has no such button.
	await browser.evaluate(
		"document.querySelector('[data-projects-files] [aria-label$=\"comparison.png from the project\"]').click()",
	);
	await browser.wait(`!${listed("comparison.png")}`);
	assert.equal(
		await browser.evaluate("document.querySelector('[aria-label=\"Remove notes.md from the project\"]')"),
		null,
	);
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

it("refuses a thread on a machine the person didn't tick", async () => {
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
					code: 'try { await tools.pi__subagents__tools__spawn({ name: "Here", task: "Go." }); } catch (error) { await tools.benv__projects__project__remember({ line: String(error).slice(0, 300) }); } return 1;',
				}),
				"Done.",
			],
		},
		context,
	);
	await page.open(`/w/${pi}?app=pi.coding.app`);
	await browser.settled("[data-projects-new]");
	await browser.click("[data-projects-new]");
	await browser.settled('input[aria-label="Project name"]');
	await browser.type('input[aria-label="Project name"]', "Spread");
	await browser.click('[data-sheet-frame] button[type="submit"]');
	await browser.settled("[data-projects-panel]");
	const session = (await browser.evaluate("location.pathname.split('/')[3]")) as WorkspaceId;
	await server.host.root(
		async (ctx) => {
			const things = await ctx.get(ThingsList, { workspace: session, kind: ProjectKind.name, from: "" });
			const { rows } = await until(things.list, (list) => list.rows.length > 0, ctx);
			const project = await ctx.get(ProjectKind.contract, {
				workspace: session,
				thing: idOf(ProjectKind, rows[0]!)!,
			});
			const machine = "another-machine" as Place["machine"];
			await project.setPlace!({ machine, place: { machine, name: "hornet", folder: "/home/ben", vms: true } }, ctx);
		},
		context,
		{ principal: page.as },
	);
	await browser.type('[data-coding-session] [contenteditable="true"]', "Go.");
	await browser.enter();
	await browser.click('[data-projects-panel] [aria-pressed="false"]');
	await browser.wait("document.querySelector('[data-projects-open=\"memory\"]')?.textContent.includes('chose where')");
	await browser.click("[data-projects-gear]");
	await browser.settled('[data-projects-place="hornet"]');
	// That machine isn't this Pi's: it can still be unticked.
	await browser.wait(
		"document.querySelector('[data-projects-place=\"hornet\"]').textContent.includes('Removed from Pi')",
	);
	// This device joins it, with its folder and VMs in reach; then the gone one goes, and the last can't.
	const here = '[data-projects-place="This device"]';
	await browser.click(`${here} label`);
	await browser.settled(`${here} [data-projects-vms]`);
	await browser.click(`${here} [data-projects-vms]`);
	await browser.wait(`document.querySelector('${here} [data-projects-vms]').getAttribute('aria-pressed') === 'true'`);
	await shot("8-settings");
	await browser.click('[data-projects-place="hornet"] label');
	await browser.wait("document.querySelector('[data-projects-place=\"hornet\"]') === null");
	await browser.wait(`document.querySelector('${here} [role="checkbox"]').getAttribute('aria-disabled') === 'true'`);
	assert.deepEqual(browser.errors, []);
});
