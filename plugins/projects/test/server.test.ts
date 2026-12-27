// The project kind on the server: a person sets the goal; one thread's note leaves the others as they are.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { ProjectKind } from "../contract.ts";
import { projectsPlugin } from "../plugin.ts";
import server from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof ProjectKind>;
beforeEach(async () => {
	k = await kindServer({ name: projectsPlugin.name, root: ROOT, server }, ProjectKind, context);
});
afterEach(() => k.close());

it("lets an Editor set the goal, and a Viewer only read it", async () => {
	const ann = await k.person("Ann");
	const vic = await k.person("Vic");
	const project = await k.thingIn(k.pi);
	await k.role(k.pi, project, { kind: "person", person: ann.person }, "editor");
	await k.role(k.pi, project, { kind: "person", person: vic.person }, "viewer");
	await k.holding(ann, k.pi, project, async (ref, ctx) => {
		await ref.setGoal!({ goal: "Ship inline comments" }, ctx);
		assert.equal(ref.setNote, undefined, "notes are the agents'");
	});
	await k.holding(vic, k.pi, project, async (ref, ctx) => {
		await until(ref.goal!, (goal) => goal === "Ship inline comments", within("the goal", ctx));
		assert.equal(ref.setGoal, undefined);
	});
});

it("keeps lines added while a person edits the memory, and refuses to overwrite any other change", async () => {
	const ann = await k.person("Ann");
	const project = await k.thingIn(k.pi);
	await k.role(k.pi, project, { kind: "person", person: ann.person }, "editor");
	await k.holding(ann, k.pi, project, async (ref, ctx) => {
		await ref.setMemory!({ memory: "- Use bun", was: "" }, ctx);
		// Edited from the empty memory while the line above came in.
		await ref.setMemory!({ memory: "Films. ", was: "" }, ctx);
		await until(ref.memory!, (memory) => memory === "Films. - Use bun", within("both", ctx));
		await assert.rejects(ref.setMemory!({ memory: "- Use npm", was: "- Use node" }, ctx));
	});
});
