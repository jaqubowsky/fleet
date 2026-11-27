import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import activity, { recordPullRequest } from "../../extensions/activity.ts";

function task(t: TestContext): string {
	const dir = mkdtempSync(join(tmpdir(), "activity-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	return dir;
}

function env(t: TestContext, values: Record<string, string>) {
	const before = Object.fromEntries(Object.keys(values).map((name) => [name, process.env[name]]));
	Object.assign(process.env, values);
	t.after(() => {
		for (const [name, value] of Object.entries(before)) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
	});
}

function runtime() {
	const handlers = new Map<string, (event?: unknown) => void>();
	return { handlers, pi: { on: (event: string, handler: (event?: unknown) => void) => handlers.set(event, handler) } };
}

test("pi appends one activity line per finished tool: time, tool, ok, agent", (t) => {
	const dir = task(t);
	env(t, { FLEET_ARTIFACTS: dirname(dir), SANDBOX_NAME: basename(dir) });
	const { handlers, pi } = runtime();
	activity(pi);

	handlers.get("tool_execution_end")?.({ toolName: "bash", isError: false });
	handlers.get("tool_execution_end")?.({ toolName: "edit", isError: true });

	const lines = readFileSync(join(dir, "logs/activity.jsonl"), "utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
	assert.deepEqual(lines.map(({ at, ...rest }) => rest), [
		{ tool: "bash", ok: true, agent: "main" },
		{ tool: "edit", ok: false, agent: "main" },
	]);
	assert.ok(lines.every((line) => !Number.isNaN(Date.parse(line.at))));
	assert.equal(existsSync(join(dir, "status.md")), false);
	assert.equal(existsSync(join(dir, "logs/status.jsonl")), false);
});

test("pi notes the pull request its gh pr create opened", (t) => {
	const dir = task(t);
	env(t, { FLEET_ARTIFACTS: dirname(dir), SANDBOX_NAME: basename(dir) });
	const { handlers, pi } = runtime();
	activity(pi);

	handlers.get("tool_result")?.({ toolName: "bash", input: { command: "gh pr create --fill" }, content: [{ type: "text", text: "https://github.com/acme/webapp/pull/2390\n" }], isError: false });

	assert.deepEqual(JSON.parse(readFileSync(join(dir, "logs/pull-request.json"), "utf8")), [{ number: 2390, url: "https://github.com/acme/webapp/pull/2390" }]);
});

test("every pull request the container opened stays listed, each once, across its repositories", (t) => {
	const dir = task(t);
	env(t, { FLEET_ARTIFACTS: dirname(dir), SANDBOX_NAME: basename(dir) });
	const { handlers, pi } = runtime();
	activity(pi);
	const created = (command: string, text: string) =>
		handlers.get("tool_result")?.({ toolName: "bash", input: { command }, content: [{ type: "text", text }], isError: false });

	created("gh pr create --fill", "https://github.com/acme/api/pull/32\n");
	created("cd ../web && gh pr create --fill", "https://github.com/acme/web/pull/129\n");
	created("gh pr create --fill", "https://github.com/acme/api/pull/32\n");
	created("for r in docs site; do (cd ../$r && gh pr create --fill); done", "https://github.com/acme/docs/pull/7\nhttps://github.com/acme/site/pull/8\n");

	assert.deepEqual(JSON.parse(readFileSync(join(dir, "logs/pull-request.json"), "utf8")), [
		{ number: 32, url: "https://github.com/acme/api/pull/32" },
		{ number: 129, url: "https://github.com/acme/web/pull/129" },
		{ number: 7, url: "https://github.com/acme/docs/pull/7" },
		{ number: 8, url: "https://github.com/acme/site/pull/8" },
	]);
});

test("a pull request another gh command printed is not the container's own", (t) => {
	const dir = task(t);
	env(t, { FLEET_ARTIFACTS: dirname(dir), SANDBOX_NAME: basename(dir) });
	const { handlers, pi } = runtime();
	activity(pi);

	handlers.get("tool_result")?.({ toolName: "bash", input: { command: "gh pr view 17 --json url" }, content: [{ type: "text", text: "https://github.com/acme/webapp/pull/17\n" }], isError: false });

	assert.equal(existsSync(join(dir, "logs/pull-request.json")), false);
});

test("a gh pr create whose output lost the URL, as under a trailing tail, notes the pull request gh reports for the branch", (t) => {
	const dir = task(t);
	const asked: string[] = [];

	recordPullRequest(dir, "cd /w/webapp && gh pr create --fill 2>&1 | tail -2", "  - Event subscriptions are in preview.\n", (cwd) => {
		asked.push(cwd ?? "");
		return "https://github.com/acme/webapp/pull/3330\n";
	});

	assert.deepEqual(asked, ["/w/webapp"]);
	assert.deepEqual(JSON.parse(readFileSync(join(dir, "logs/pull-request.json"), "utf8")), [{ number: 3330, url: "https://github.com/acme/webapp/pull/3330" }]);
});

test("a gh pr create that printed its URL asks gh nothing more", (t) => {
	const dir = task(t);
	let asked = 0;

	recordPullRequest(dir, "gh pr create --fill", "https://github.com/acme/webapp/pull/2390\n", () => {
		asked++;
		return "";
	});

	assert.equal(asked, 0);
});
