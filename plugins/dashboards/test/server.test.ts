// The dashboard kind on the server: a person chooses what it shows, a Viewer only sees it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { DashboardKind } from "../contract.ts";
import { dashboardsPlugin } from "../plugin.ts";
import server from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof DashboardKind>;
beforeEach(async () => {
	k = await kindServer({ name: dashboardsPlugin.name, root: ROOT, server }, DashboardKind, context);
});
afterEach(() => k.close());

it("lets an Editor choose what it shows, and a Viewer only see it", async () => {
	const ann = await k.person("Ann");
	const vic = await k.person("Vic");
	const dashboard = await k.thingIn(k.pi);
	await k.role(k.pi, dashboard, { kind: "person", person: ann.person }, "editor");
	await k.role(k.pi, dashboard, { kind: "person", person: vic.person }, "viewer");
	await k.holding(ann, k.pi, dashboard, async (ref, ctx) => {
		await until(ref.chosen!, (chosen) => chosen === null, within("nothing yet", ctx));
		for (const name of ["Revenue", "Sign-ups"])
			await ref.show!({ artifact: { workspace: k.pi, thing: dashboard as ThingId, name } }, ctx);
	});
	await k.holding(vic, k.pi, dashboard, async (ref, ctx) => {
		await until(ref.chosen!, (chosen) => chosen?.name === "Sign-ups", within("the last one", ctx));
		assert.equal(ref.show, undefined);
	});
});
