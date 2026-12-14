import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fakeIo } from "./fake-io.ts";
import { CHANGED_FILES_PROBE, overlap } from "./overlap.ts";

const REPO = "/work/app";

function fleetOf(tasks: Record<string, { status?: string; repo?: string; files: [string, string][] }>) {
	const answers: Record<string, unknown> = {
		"sbx ls": Object.entries(tasks).map(([name, t]) => ({ name, agent: "claude", status: t.status ?? "running", workspaces: [] })),
	};
	for (const [name, t] of Object.entries(tasks)) {
		answers[`read /home/me/.fleet/config/fleet/${name}.json`] = JSON.stringify({
			version: 1,
			task: `/tasks/${name}`,
			repositories: [{ repo: t.repo ?? REPO, workspace: `/private/${name}`, name: "app", base: "main", baseSha: "abc", branch: name, served: "app" }],
		});
		answers[`sbx exec ${name} `] = JSON.stringify(t.files.map(([status, path]) => ({ status, path })));
	}
	return fakeIo(answers);
}

test("a file two running tasks of one repository change is listed with both tasks", () => {
	const io = fleetOf({
		"claude-app-a": { files: [["M", "src/record.ts"], ["M", "src/only-a.ts"]] },
		"claude-app-b": { files: [["M", "src/record.ts"]] },
	});

	const report = overlap(REPO, io);

	assert.match(report, /^src\/record\.ts\s+claude-app-a, claude-app-b$/m);
	assert.doesNotMatch(report, /only-a/);
});

test("new names that start with the same number in one directory are a collision, whatever they are called", () => {
	const io = fleetOf({
		"claude-app-a": { files: [["A", "db/migrations/0701_add_returns/migration.sql"], ["A", "docs/adr/0073-returns.md"]] },
		"claude-app-b": { files: [["?", "db/migrations/0701_add_values/migration.sql"], ["A", "docs/adr/0074-values.md"]] },
	});

	const report = overlap(REPO, io);

	assert.match(report, /^db\/migrations\/0701\s+claude-app-a 0701_add_returns, claude-app-b 0701_add_values$/m);
	assert.doesNotMatch(report, /docs\/adr/);
});

test("a numbered file only edited, a stopped task and another repository's task collide with nothing", () => {
	const io = fleetOf({
		"claude-app-a": { files: [["M", "docs/adr/0067-rules.md"], ["A", "db/migrations/0701_a/migration.sql"]] },
		"claude-app-b": { files: [["A", "docs/adr/0067-other.md"]] },
		"claude-app-c": { status: "stopped", files: [["A", "db/migrations/0701_c/migration.sql"]] },
		"claude-other-d": { repo: "/work/other", files: [["A", "db/migrations/0701_d/migration.sql"]] },
	});

	const report = overlap(REPO, io);

	assert.equal(report, "no file or numbered name is shared by two running tasks of /work/app");
	assert.equal(io.calls.some(c => c[0] === "sbx" && c[1] === "exec" && (c[2] === "claude-app-c" || c[2] === "claude-other-d")), false);
});

test("the probe lists committed, uncommitted and untracked changes since the merge base, and nothing main added", t => {
	const dir = mkdtempSync(join(tmpdir(), "fleet-overlap-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
	git("init", "-qb", "main");
	git("config", "user.name", "Overlap test");
	git("config", "user.email", "overlap@example.test");
	git("config", "commit.gpgsign", "false");
	writeFileSync(join(dir, "kept.txt"), "base\n");
	writeFileSync(join(dir, "edited.txt"), "base\n");
	git("add", ".");
	git("commit", "-qm", "base");
	git("switch", "-qc", "task");
	mkdirSync(join(dir, "migrations"));
	writeFileSync(join(dir, "migrations", "0701_task.sql"), "create\n");
	git("add", ".");
	git("commit", "-qm", "task");
	git("switch", "-q", "main");
	writeFileSync(join(dir, "main-only.txt"), "main\n");
	git("add", ".");
	git("commit", "-qm", "main moves");
	git("update-ref", "refs/remotes/origin/main", "HEAD");
	git("switch", "-q", "task");
	writeFileSync(join(dir, "edited.txt"), "changed\n");
	writeFileSync(join(dir, "new file.txt"), "untracked\n");

	const files = JSON.parse(execFileSync(process.execPath, ["-e", CHANGED_FILES_PROBE, JSON.stringify({ workspace: dir, base: "refs/remotes/origin/main" })], { encoding: "utf8" }));

	assert.deepEqual(files, [
		{ status: "M", path: "edited.txt" },
		{ status: "A", path: "migrations/0701_task.sql" },
		{ status: "?", path: "new file.txt" },
	]);
});
