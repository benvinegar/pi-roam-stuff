// A thread's worktree in a real repository: its own folder and branch from the remote's default branch, and no removal
// while work in it isn't committed.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BRANCH_PATTERN, makeWorktree, removeWorktree } from "../worktrees.ts";

let base: string;
let repo: string;
const git = (cwd: string, ...args: string[]) =>
	execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", ...args], { cwd, encoding: "utf8" }).trim();

/** An environment that runs commands here, with a home of its own. */
const env = {
	exec: async (argv: readonly string[], options: { env?: object; onOutput?: (...args: unknown[]) => void }) => {
		const [program, ...args] = argv;
		const ran = spawnSync(program!, args, { env: { ...process.env, ...options.env, HOME: join(base, "home") } });
		options.onOutput?.(String(ran.stdout), context, { stream: "stdout" });
		options.onOutput?.(String(ran.stderr), context, { stream: "stderr" });
		return { ok: true, value: { exitCode: ran.status } };
	},
} as unknown as Parameters<typeof makeWorktree>[0];

beforeEach(() => {
	base = realpathSync(mkdtempSync(join(tmpdir(), "pi-projects-git-")));
	const origin = join(base, "origin");
	execFileSync("git", ["init", "-q", "-b", "main", origin]);
	writeFileSync(join(origin, "a.txt"), "one\n");
	git(origin, "add", ".");
	git(origin, "commit", "-qm", "one");
	repo = join(base, "films");
	execFileSync("git", ["clone", "-q", origin, repo]);
	// The remote moves on, and the clone has work of its own on another branch.
	writeFileSync(join(origin, "b.txt"), "two\n");
	git(origin, "add", ".");
	git(origin, "commit", "-qm", "two");
	git(repo, "checkout", "-qb", "mine");
	writeFileSync(join(repo, "a.txt"), "changed\n");
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

it("starts from the remote's newest default branch and leaves the repository's own work alone", async () => {
	const made = await makeWorktree(env, repo, "threads/trailer", context);
	assert.deepEqual(made, {
		folder: join(base, "home/.pi-projects/films/threads-trailer"),
		base: "origin/main",
		fresh: true,
	});
	assert.ok(existsSync(join(made.folder, "b.txt")), "the newest commit");
	assert.equal(git(made.folder, "branch", "--show-current"), "threads/trailer");
	assert.equal(git(repo, "status", "--short"), "M a.txt");
	await assert.rejects(makeWorktree(env, repo, "threads/trailer", context), /already exists/);
});

it("removes a worktree only once its work is committed, and never another folder", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	writeFileSync(join(folder, "c.txt"), "three\n");
	await assert.rejects(removeWorktree(env, folder, context), /untracked|modified/);
	git(folder, "add", ".");
	git(folder, "commit", "-qm", "three");
	await removeWorktree(env, folder, context);
	assert.equal(existsSync(folder), false);
	assert.match(git(repo, "log", "-1", "--format=%s", "cut"), /three/, "the branch stays");
	await assert.rejects(removeWorktree(env, repo, context), /not a worktree made here/);
});

it("takes no branch git or a shell would read as something else", () => {
	const pattern = new RegExp(BRANCH_PATTERN);
	for (const good of ["fix-login", "threads/v1.2_x"]) assert.match(good, pattern);
	for (const bad of ["-D", "a b", "a;b", "../x", "a//b", "a/"]) assert.doesNotMatch(bad, pattern);
});
