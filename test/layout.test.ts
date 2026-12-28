// Every folder in `plugins/` is a whole plugin, set up like the others. This is what a new plugin has to satisfy, and
// the only test a plugin that is just a stylesheet needs besides `together.e2e.test.ts`.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(`${ROOT}${path}`, "utf8");
const names = readdirSync(`${ROOT}plugins`, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name);

for (const name of names) {
	it(`plugins/${name} is set up like the others`, () => {
		const dir = `plugins/${name}`;
		for (const file of ["plugin.json", "package.json", "tsconfig.json", "README.md", "CHANGELOG.md", "LICENSE"])
			assert.ok(existsSync(`${ROOT}${dir}/${file}`), `${dir}/${file} is missing`);

		const manifest = JSON.parse(read(`${dir}/plugin.json`));
		const pkg = JSON.parse(read(`${dir}/package.json`));
		assert.equal(manifest.name, `benv.${name}`);
		assert.equal(pkg.name, `@benvinegar/pi-roam-${name}`);
		assert.equal(pkg.version, manifest.version, "package.json and plugin.json give different versions");
		assert.equal(pkg.repository.directory, dir);
		assert.ok(
			read(`${dir}/CHANGELOG.md`).includes(`## [${manifest.version}]`),
			`no ${manifest.version} in the changelog`,
		);

		assert.ok(pkg.scripts.check, "no check script");
		if (existsSync(`${ROOT}${dir}/test`)) assert.ok(pkg.scripts.test, "has tests, but no test script");
		for (const file of ["biome.json", "package-lock.json"])
			assert.ok(!existsSync(`${ROOT}${dir}/${file}`), `${dir}/${file}: the root's serves every plugin`);
		assert.ok(read("README.md").includes(`](${dir})`), "not in the README's table");
	});
}
