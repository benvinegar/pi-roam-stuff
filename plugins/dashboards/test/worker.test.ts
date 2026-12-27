// A dashboard's agent on a real worker with a faux model: it is told that the dashboard is empty, can't show what isn't
// an artifact of the session, and is told what shows once it does.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type ThingId, Workspace } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { DashboardKind } from "../contract.ts";
import { pluginCopy } from "./plugin-copy.ts";

let t: TestServer;
let h: TestHarness;
let copy: Awaited<ReturnType<typeof pluginCopy>>;
beforeEach(async () => {
	copy = await pluginCopy();
	t = await testServer({ plugins: [copy.dir, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [copy.dir], settings: "agent thing" }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
		await copy?.remove();
	}
});

const show = (artifact: ThingId) =>
	fauxAssistantMessage(
		[
			fauxToolCall("codemode", {
				code: `return await tools.benv__dashboards__dashboard__show({ artifact: "${artifact}" });`,
			}),
		],
		{ stopReason: "toolUse" },
	);

it("tells the agent what the dashboard shows, and lets it show an artifact", async () => {
	const principal = await owner(t, context);
	const make = (kind: string, name: string, input: object) =>
		t.host.root(
			async (ctx) => {
				const here = await ctx.get(Workspace, { workspace: h.workspace });
				return (
					await here.makeThing!({ kind, name, input } as Parameters<NonNullable<typeof here.makeThing>>[0], ctx)
				).thing;
			},
			context,
			{ principal },
		);
	const dashboard = await make(DashboardKind.name, "Sales", {});
	const document = await make(DocumentKind.name, "Revenue", { markdown: "# Revenue" });
	const chosen = (value: unknown) => (value as { chosen?: { value: { name: string } | null } }).chosen?.value;
	await h.held(dashboard, ({ ref }) => chosen(ref) === null, context);
	h.respond([fauxAssistantMessage([fauxText("Hello.")])]);
	await h.ask("Hi", context);
	assert.match(h.sections().get("dashboard") ?? "", /It shows nothing yet/);

	// The dashboard itself is no artifact.
	h.respond([show(dashboard), show(document), fauxAssistantMessage([fauxText("There it is.")])]);
	assert.equal((await h.ask("Show my revenue", context)).status, "done");
	await h.held(dashboard, ({ ref }) => chosen(ref)?.name === "Revenue", context);
	h.respond([fauxAssistantMessage([fauxText("Yes.")])]);
	await h.ask("Is it there?", context);
	const section = h.sections().get("dashboard") ?? "";
	assert.match(section, /It shows "Revenue"/);
	assert.match(section, /in this session/);
	assert.deepEqual(h.errors, []);
});
