import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
	artifacts,
	build,
	down,
	exec,
	execScript,
	ls,
	peek,
	resolveSandbox,
	sessionUsage,
	steer,
} from "./commands.ts";
import { SAMPLE_PROFILES } from "../profile/fixture.ts";
import { fakeIo, liveTerminals } from "./fake-io.ts";
import { checkoutProbe, commitsProbe, type Sandbox } from "./status.ts";
import { KINDS, type Kind, SEATS } from "../harness.ts";

const running = {
	"sbx ls --json": [
		{ name: "pi-a", agent: "pi", status: "running", workspaces: ["/r"] },
	],
};
const task = "/home/me/.fleet/tasks/r/pi-a";
const row = (
	name: string,
	kind: Kind = KINDS.pi,
	workspaces = ["/r"],
): Sandbox => ({ name, status: "running", workspaces, kind });
const request = (at: string, cacheRead: number) =>
	JSON.stringify({
		type: "message",
		timestamp: at,
		message: {
			role: "assistant",
			model: "m",
			usage: {
				input: 10,
				output: 1,
				cacheRead,
				cacheWrite: 0,
				cost: { total: 0.01 },
			},
			content: [],
		},
	});
const sessions = {
	[`list ${task}/logs/sessions`]: ["--r--"],
	[`stat ${task}/logs/sessions/--r--`]: {
		size: 0,
		mtime: new Date(0),
		dir: true,
	},
	[`list ${task}/logs/sessions/--r--`]: [
		"2026-09-21T12-01-18-932Z_s1.jsonl",
		"subagent-artifacts",
	],
	[`stat ${task}/logs/sessions/--r--/2026-09-21T12-01-18-932Z_s1.jsonl`]: {
		size: 10,
		mtime: new Date(0),
		dir: false,
	},
	[`stat ${task}/logs/sessions/--r--/subagent-artifacts`]: {
		size: 0,
		mtime: new Date(0),
		dir: true,
	},
	[`read ${task}/logs/sessions/--r--/2026-09-21T12-01-18-932Z_s1.jsonl`]: [
		request("2026-09-21T12:02:02Z", 0),
		request("2026-09-21T12:02:16Z", 90),
	].join("\n"),
	"git log --format=%h\t%cI --since=2026-09-21T12:02:02Z web-1":
		"abc1234\t2026-09-21T12:02:10Z",
};

test("a stopped container rejects a steer without waking it", () => {
	const io = fakeIo();

	assert.throws(() => steer({ ...row("pi-a"), status: "stopped" }, "go", io), /fleet start pi-a/);

	assert.deepEqual(io.calls, []);
});

test("steer logs the prompt before sending it", () => {
	const io = fakeIo(liveTerminals("pi-webapp-web-1"));
	steer(row("pi-webapp-web-1"), 'zrób analizę "x"', io);
	const logged = io.calls.find((c) => c[0] === "append");
	assert.equal(logged?.[1], "/home/me/.fleet/tasks/fleet-events.log");
	assert.match(
		logged?.[2] ?? "",
		/t1 steer pi-webapp-web-1 session= "zrób analizę \\"x\\""/,
	);
	assert.deepEqual(io.calls.at(-1), ["hc", "send", "t2", 'zrób analizę "x"']);
	assert.deepEqual(io.lines, ["pi-webapp-web-1: steered"]);
});

test("steer sends a ~/.fleet path as the absolute path the container mounts, and leaves the container's own ~ alone", () => {
	const io = fakeIo(liveTerminals("pi-a"));

	steer(row("pi-a"), "Deliver ~/.fleet/tasks/r/pi-a/ticket.md (\"~/.fleet/tasks/r/runbook\"), TICKET=~/.fleet/tasks/r/pi-a `~/.fleet/tasks/r/notes`; skills: ~/.claude/skills", io);

	assert.equal(
		io.calls.at(-1)?.[3],
		'Deliver /home/me/.fleet/tasks/r/pi-a/ticket.md ("/home/me/.fleet/tasks/r/runbook"), TICKET=/home/me/.fleet/tasks/r/pi-a `/home/me/.fleet/tasks/r/notes`; skills: ~/.claude/skills',
	);
	assert.match(io.calls.find((c) => c[0] === "append")?.[2] ?? "", /session= "Deliver \/home\/me\/\.fleet\/tasks\/r\/pi-a\/ticket\.md/);
});

const builtStamp = "/home/me/.fleet/tasks/r/pi-webapp-web-1/logs/image-stamp";

test("steer names a sandbox built from an older harness, and still steers", () => {
	const io = fakeIo({
		...liveTerminals("pi-webapp-web-1"),
		"git log -1 --format=%h": "f7e7f1a",
		"read /home/me/.fleet/cache/pi/image-stamp": "f7e7f1a\n",
		[`read ${builtStamp}`]: "31e3d51\n",
	});

	steer(row("pi-webapp-web-1"), "go", io, "/root");

	assert.match(
		io.lines[0],
		/^pi-webapp-web-1 was built from harness 31e3d51, and the harness is now f7e7f1a: .*down and up again/,
	);
	assert.ok(io.calls.some((c) => c[0] === "hc" && c[1] === "send"));
});

test("steer names an older harness once, and again only when the advice changes", () => {
	const io = fakeIo({
		...liveTerminals("pi-webapp-web-1"),
		"git log -1 --format=%h": "f7e7f1a",
		"read /home/me/.fleet/cache/pi/image-stamp": "31e3d51\n",
		[`read ${builtStamp}`]: "31e3d51\n",
	});

	steer(row("pi-webapp-web-1"), "go", io, "/root");
	steer(row("pi-webapp-web-1"), "go on", io, "/root");
	const beforeBuild = io.lines.filter((line) => line.includes("was built from")).length;
	io.files["/home/me/.fleet/cache/pi/image-stamp"] = "f7e7f1a\n";
	steer(row("pi-webapp-web-1"), "and on", io, "/root");

	assert.equal(beforeBuild, 1);
	const warnings = io.lines.filter((line) => line.includes("was built from"));
	assert.equal(warnings.length, 2);
	assert.doesNotMatch(warnings[1], /fleet build/);
	assert.equal(io.lines.filter((line) => line.endsWith(": steered")).length, 3);
});

test("steer asks for a build first when the image is older than the harness too", () => {
	const io = fakeIo({
		...liveTerminals("pi-webapp-web-1"),
		"git log -1 --format=%h": "f7e7f1a",
		"read /home/me/.fleet/cache/pi/image-stamp": "31e3d51\n",
		[`read ${builtStamp}`]: "31e3d51\n",
	});

	steer(row("pi-webapp-web-1"), "go", io, "/root");

	assert.match(io.lines[0], /^pi-webapp-web-1 was built from harness 31e3d51, .*fleet build --pi.*down and up again/);
});

test("steer of a variant sandbox names it stale only when its tag was rebuilt, never because this checkout moved", () => {
	const answers = {
		...liveTerminals("claude-webapp-web-1"),
		"git log -1 --format=%h": "f7e7f1a",
		"read /home/me/.fleet/config/fleet/claude-webapp-web-1.json": JSON.stringify({
			version: 1,
			task: "/home/me/.fleet/tasks/r/claude-webapp-web-1",
			image: "my-claude:x",
			repositories: [{ repo: "/w/webapp", name: "acme/webapp", base: "main", baseSha: "3".repeat(40), branch: "web-1", workspace: "/w/webapp", served: "" }],
		}),
		"read /home/me/.fleet/tasks/r/claude-webapp-web-1/logs/image-stamp": "a1b2c3d\n",
	};
	const variant = { name: "claude-webapp-web-1", status: "running", workspaces: ["/w/webapp"], kind: KINDS.claude };
	const same = fakeIo({ ...answers, "read /home/me/.fleet/cache/claude/image-stamp-x": "a1b2c3d\n" }, SEATS.claude);
	const rebuilt = fakeIo({ ...answers, "read /home/me/.fleet/cache/claude/image-stamp-x": "e5f6a7b\n" }, SEATS.claude);

	steer(variant, "go", same, "/root");
	steer(variant, "go", rebuilt, "/root");

	assert.ok(!same.lines.some((line) => /built from/.test(line)), same.lines.join("\n"));
	assert.match(rebuilt.lines[0], /^claude-webapp-web-1 was built from harness a1b2c3d, and my-claude:x is now e5f6a7b: take it down and up again/);
});

test("steer says a sandbox with no recorded stamp came from an unknown harness", () => {
	const io = fakeIo({
		...liveTerminals("pi-webapp-web-1"),
		"git log -1 --format=%h": "f7e7f1a",
		"read /home/me/.fleet/cache/pi/image-stamp": "f7e7f1a\n",
	});

	steer(row("pi-webapp-web-1"), "go", io, "/root");

	assert.match(io.lines[0], /^pi-webapp-web-1 was built from an unknown harness, and the harness is now f7e7f1a/);
});

test("steer stays quiet for a sandbox built from the current harness, even when the image is older", () => {
	const io = fakeIo({
		...liveTerminals("pi-webapp-web-1"),
		"git log -1 --format=%h": "f7e7f1a",
		"read /home/me/.fleet/cache/pi/image-stamp": "31e3d51\n",
		[`read ${builtStamp}`]: "f7e7f1a\n",
	});

	steer(row("pi-webapp-web-1"), "go", io, "/root");

	assert.deepEqual(io.lines, ["pi-webapp-web-1: steered"]);
});

test("steer to a container whose tab closed asks for fleet start and sends nothing", () => {
	const io = fakeIo(liveTerminals("pi-b"));

	assert.throws(() => steer(row("pi-a"), "go", io), /no terminal runs its agent; run fleet start pi-a first/);

	assert.ok(!io.calls.some((c) => c[1] === "send"));
});

const onRemote = (workspace: string, head: string) =>
	`sbx exec pi-a sh -c cd "$1" && git for-each-ref --contains "$2" --format='%(refname)' refs/remotes -- ${workspace} ${head}`;
const remoteRefs = onRemote("/r", "abc");

const twoRepositories = {
	version: 1,
	task: "/home/me/.fleet/tasks/r/pi-a",
	repositories: [
		{
			repo: "/r",
			name: "acme/fe",
			base: "main",
			baseSha: "1".repeat(40),
			branch: "task",
			workspace: "/r",
			served: "",
		},
		{
			repo: "/api",
			name: "acme/api",
			base: "develop",
			baseSha: "2".repeat(40),
			branch: "task",
			workspace: "/tmp/fleet-repos/api",
			served: "",
		},
	],
};
const apiProbe =
	'sbx exec pi-a sh -c cd "$1" && printf "%s\\t%s\\t%s" "$(git branch --show-current)" "$(git status --porcelain | wc -l | tr -d " ")" "$(git rev-parse HEAD)" -- /tmp/fleet-repos/api';
const twoRepositoryAnswers = {
	...running,
	"read /home/me/.fleet/config/fleet/pi-a.json": JSON.stringify(twoRepositories),
	[`sbx exec pi-a sh -c ${checkoutProbe}`]: `task\t0\t${"3".repeat(40)}`,
	'sbx exec pi-a sh -c cd "$1" && printf': `task\t0\t${"3".repeat(40)}`,
	[apiProbe]: `task\t1\t${"4".repeat(40)}`,
};

test("down keeps both clones when the API has dirty or unlanded work", () => {
	const dirty = fakeIo(twoRepositoryAnswers);

	assert.throws(() => down("pi-a", {}, dirty), /acme\/api.*1 uncommitted/);
	assert.ok(!dirty.calls.some((call) => call[0] === "sbx" && call[1] === "rm"));

	const unlanded = fakeIo({
		...twoRepositoryAnswers,
		[apiProbe]: `task\t0\t${"4".repeat(40)}`,
		[`git /api merge-base --is-ancestor ${"4".repeat(40)} refs/fleet/pi-a/api/landed`]:
			new Error("exit 1"),
	});
	assert.throws(() => down("pi-a", {}, unlanded), /acme\/api.*not landed/);
	assert.ok(
		!unlanded.calls.some((call) => call[0] === "sbx" && call[1] === "rm"),
	);
});

test("down takes both clones once each head is under its landed anchor", () => {
	const io = fakeIo({ ...twoRepositoryAnswers, [apiProbe]: `task\t0\t${"4".repeat(40)}` });

	down("pi-a", {}, io);

	assert.ok(
		io.calls.some(
			(call) =>
				call.join(" ") ===
				`git /api merge-base --is-ancestor ${"4".repeat(40)} refs/fleet/pi-a/api/landed`,
		),
	);
	assert.ok(io.calls.some((call) => call[0] === "sbx" && call[1] === "rm"));
});

test("down passes a repository still on its recorded base", () => {
	const io = fakeIo({
		...twoRepositoryAnswers,
		[apiProbe]: `task\t0\t${"2".repeat(40)}`,
		[`git /api merge-base --is-ancestor ${"2".repeat(40)} refs/fleet/pi-a/api/landed`]:
			new Error("exit 1"),
	});

	down("pi-a", {}, io);

	assert.ok(io.calls.some((call) => call[0] === "sbx" && call[1] === "rm"));
});

test("down passes a repository whose detached head is on its own clone's remote", () => {
	const head = "4".repeat(40);
	const io = fakeIo({
		...twoRepositoryAnswers,
		[apiProbe]: `\t0\t${head}`,
		[`git /api merge-base --is-ancestor ${head} refs/fleet/pi-a/api/landed`]:
			new Error("exit 1"),
		[onRemote("/tmp/fleet-repos/api", head)]: "refs/remotes/origin/AGE-898",
	});

	down("pi-a", {}, io);

	assert.ok(io.calls.some((call) => call[0] === "sbx" && call[1] === "rm"));
});

test("down refuses a dirty container without --force", () => {
	const io = fakeIo({ ...running, "sbx exec pi-a sh -c": "web-1\t2\tabc" });
	assert.throws(() => down("pi-a", {}, io), /2 uncommitted file\(s\) on web-1/);
	assert.ok(!io.calls.some((c) => c[1] === "rm"));
});

test("down refuses a container whose commits never reached the repo", () => {
	const io = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"git cat-file -e abc^{commit}": new Error("missing"),
		[remoteRefs]: "",
	});
	assert.throws(
		() => down("pi-a", {}, io),
		/commits on web-1 that never reached \/r; run fleet land first/,
	);
	assert.ok(!io.calls.some((c) => c[1] === "rm"));
});

test("down passes a head the repo lacks once the container pushed it to its own origin", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"git cat-file -e abc^{commit}": new Error("missing"),
		[remoteRefs]: "refs/remotes/origin/web-1",
		"git rev-parse --verify --quiet refs/heads/web-1": new Error("exit 1"),
		"git log --format=%h\t%cI --since=2026-09-21T12:02:02Z web-1": new Error(
			"fatal: ambiguous argument 'web-1': unknown revision",
		),
	});

	down("pi-a", {}, io);

	assert.deepEqual(io.calls.at(-1), ["sbx", "rm", "-f", "pi-a"]);
});

test("down sums the task's sessions into usage.json, closes the tab, then removes", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		...liveTerminals("pi-a"),
	});
	down("pi-a", {}, io);
	const order = io.calls.map((c) => c.slice(0, 3).join(" "));
	const at = (prefix: string) => {
		const i = order.findIndex((o) => o.startsWith(prefix));
		assert.ok(i >= 0, `${prefix} was called`);
		return i;
	};
	assert.ok(at("git /r cat-file") < at(`write ${task}/logs/usage.json`));
	assert.ok(at(`write ${task}/logs/usage.json`) < at("hc kill t2"));
	assert.ok(at("hc kill t2") < at("sbx rm -f"));
	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.totals.requests, 2);
	assert.deepEqual(usage.runs[0].commits, ["abc1234"]);
	assert.ok(
		io.lines.some(
			(l) =>
				l ===
				`pi-a: usage 2 requests, 1 run(s), cache hit 82% (1 miss), 0 compaction(s), 0 model change(s), cost 0.02 -> ${task}/logs/usage.json`,
		),
		io.lines.join("\n"),
	);
	assert.match(io.lines.join("\n"), /^pi-a: working \d+m, waiting for a steer \d+m, waiting for a background job \d+m, away \d+m$/m);
	assert.ok(!io.calls.some((c) => c[0] === "sbx" && c[1] === "cp"));
});

test("down counts each message once when a resumed session repeats the one before it", () => {
	const turn = (id: string, at: string) =>
		JSON.stringify({ type: "assistant", timestamp: at, message: { id, role: "assistant", model: "claude-opus-5-5", usage: { input_tokens: 1_000_000 }, content: [] } });
	const file = { size: 10, mtime: new Date(0), dir: false };
	const dir = `${task}/logs/sessions/--r--`;
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		[`list ${dir}`]: ["first.jsonl", "resumed.jsonl"],
		[`stat ${dir}/first.jsonl`]: file,
		[`stat ${dir}/resumed.jsonl`]: file,
		[`read ${dir}/first.jsonl`]: turn("a", "2026-09-21T12:02:02Z"),
		[`read ${dir}/resumed.jsonl`]: [turn("a", "2026-09-21T12:02:02Z"), turn("b", "2026-09-21T12:30:00Z")].join("\n"),
	});

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.totals.requests, 2);
	assert.equal(usage.totals.cost, 8);
});

test("a sandbox's usage reads main and sub-agent transcripts in time order without a down", () => {
	const turn = (id: string, at: string, skill?: string) =>
		JSON.stringify({ type: "assistant", timestamp: at, message: { id, role: "assistant", model: "claude-opus-5-5", usage: { input_tokens: 1000, cache_read_input_tokens: 200_000 }, content: skill ? [{ type: "tool_use", name: "Skill", input: { skill } }] : [] } });
	const dir = `${task}/logs/sessions/projects/-w-webapp`;
	const folder = { size: 0, mtime: new Date(0), dir: true };
	const file = { size: 10, mtime: new Date(0), dir: false };
	const io = fakeIo({
		[`list ${task}/logs/sessions`]: ["projects"],
		[`stat ${task}/logs/sessions/projects`]: folder,
		[`list ${task}/logs/sessions/projects`]: ["-w-webapp"],
		[`stat ${dir}`]: folder,
		[`list ${dir}`]: ["main.jsonl", "main"],
		[`stat ${dir}/main.jsonl`]: file,
		[`stat ${dir}/main`]: folder,
		[`list ${dir}/main`]: ["subagents"],
		[`stat ${dir}/main/subagents`]: folder,
		[`list ${dir}/main/subagents`]: ["agent-a1.jsonl"],
		[`stat ${dir}/main/subagents/agent-a1.jsonl`]: file,
		[`read ${dir}/main.jsonl`]: [
			turn("m1", "2026-10-30T10:00:00.000Z"),
			turn("m2", "2026-10-30T10:40:00.000Z", "resolving-merge-conflicts"),
			turn("m3", "2026-10-30T10:50:00.000Z"),
		].join("\n"),
		[`read ${dir}/main/subagents/agent-a1.jsonl`]: [
			turn("s1", "2026-10-30T10:10:00.000Z"),
			turn("s2", "2026-10-30T10:30:00.000Z"),
		].join("\n"),
	});

	const runs = sessionUsage(task, io)?.runs ?? [];

	assert.deepEqual(
		runs.map((r) => [r.skill, r.started_at, r.finished_at]),
		[
			["direct", "2026-10-30T10:00:00.000Z", "2026-10-30T10:00:00.000Z"],
			["direct", "2026-10-30T10:10:00.000Z", "2026-10-30T10:30:00.000Z"],
			["resolving-merge-conflicts", "2026-10-30T10:40:00.000Z", "2026-10-30T10:50:00.000Z"],
		],
	);
	assert.ok(!io.calls.some((c) => c[0] === "write" || c[0] === "sbx"));
});

test("down excludes a stopped night from running time", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"read /home/me/.fleet/tasks/fleet-events.log": [
			"2026-09-21T12:00:00Z t30 created pi-a session=s runtime=1",
			"2026-09-21T13:00:00Z t30 stop pi-a session=s",
			"2026-09-22T01:00:00Z t30 start pi-a session=s",
		].join("\n"),
	});
	io.now = () => new Date("2026-09-22T02:00:00Z");

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.runtime?.coverage, "complete");
	assert.equal(usage.usage_scope, "container_lifetime");
	assert.equal(usage.runtime?.elapsed_ms, 14 * 3600_000);
	assert.equal(usage.runtime?.stopped_ms, 12 * 3600_000);
	assert.equal(usage.runtime?.running_ms, 2 * 3600_000);
	assert.equal(usage.runtime?.stop_count, 1);
	assert.equal(usage.runtime?.restart_count, 1);
	assert.equal(usage.totals.requests, 2);
	assert.ok(io.lines.some((line) => line.includes("running 120m, stopped 720m")));
});

test("down keeps usage from an older container out of the new runtime", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"read /home/me/.fleet/tasks/fleet-events.log": [
			"2026-09-21T12:00:00Z t30 created pi-a session=s runtime=1",
			"2026-09-21T12:30:00Z t30 down pi-a session=s",
			"2026-09-21T13:00:00Z t30 created pi-a session=s runtime=1",
		].join("\n"),
		[`read ${task}/logs/sessions/--r--/2026-09-21T12-01-18-932Z_s1.jsonl`]: [
			request("2026-09-21T12:02:02Z", 0),
			request("2026-09-21T13:02:02Z", 90),
			request("2026-09-21T15:02:02Z", 90),
		].join("\n"),
		[`read ${task}/logs/activity.jsonl`]: [
			JSON.stringify({ at: "2026-09-21T12:10:00Z", tool: "bash", ok: false, agent: "main" }),
			JSON.stringify({ at: "2026-09-21T13:10:00Z", tool: "read", ok: true, agent: "main" }),
			JSON.stringify({ at: "2026-09-21T15:10:00Z", tool: "read", ok: true, agent: "main" }),
		].join("\n"),
	});
	io.now = () => new Date("2026-09-21T14:00:00Z");

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.runtime.elapsed_ms, 3600_000);
	assert.equal(usage.totals.requests, 1);
	assert.equal(usage.totals.cost, 0.01);
	assert.equal(usage.tools.calls, 1);
	assert.equal(usage.tools.failed, 0);
});

test("down flags long tool-activity gaps without calling them stopped time", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"read /home/me/.fleet/tasks/fleet-events.log": "2026-09-21T12:00:00Z t30 created pi-a session=s runtime=1",
		[`read ${task}/logs/activity.jsonl`]: [
			JSON.stringify({ at: "2026-09-21T12:10:00Z", tool: "read", ok: true, agent: "main" }),
			JSON.stringify({ at: "2026-09-21T12:20:00Z", tool: "bash", ok: true, agent: "main" }),
		].join("\n"),
	});
	io.now = () => new Date("2026-09-21T13:00:00Z");

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.runtime.running_ms, 3600_000);
	assert.equal(usage.runtime.stopped_ms, 0);
	assert.equal(usage.tools?.silence_threshold_ms, 15 * 60_000);
	assert.deepEqual(usage.tools?.activity_gaps, [{ from: "2026-09-21T12:20:00.000Z", to: "2026-09-21T13:00:00.000Z", running_ms: 40 * 60_000 }]);
});

test("a stopped night is not flagged as tool inactivity", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"read /home/me/.fleet/tasks/fleet-events.log": [
			"2026-09-21T12:00:00Z t30 created pi-a session=s runtime=1",
			"2026-09-21T12:02:00Z t30 stop pi-a session=s",
			"2026-09-22T00:02:00Z t30 start pi-a session=s",
		].join("\n"),
		[`read ${task}/logs/activity.jsonl`]: [
			JSON.stringify({ at: "2026-09-21T12:01:00Z", tool: "read", ok: true, agent: "main" }),
			JSON.stringify({ at: "2026-09-22T00:03:00Z", tool: "bash", ok: true, agent: "main" }),
		].join("\n"),
	});
	io.now = () => new Date("2026-09-22T00:04:00Z");

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.deepEqual(usage.tools?.activity_gaps, []);
	assert.equal(usage.runtime.running_ms, 4 * 60_000);
});

test("down includes an unfinished stop without treating it as running", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"read /home/me/.fleet/tasks/fleet-events.log": [
			"2026-09-21T12:00:00Z t30 created pi-a session=s runtime=1",
			"2026-09-21T13:00:00Z t30 stop pi-a session=s",
		].join("\n"),
	});
	io.now = () => new Date("2026-09-22T02:00:00Z");

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.runtime?.stopped_ms, 13 * 3600_000);
	assert.equal(usage.runtime?.running_ms, 3600_000);
	assert.equal(usage.runtime?.restart_count, 0);
});

test("legacy runtime coverage is unknown rather than zero stopped time", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"read /home/me/.fleet/tasks/fleet-events.log": "2026-09-21T12:00:00Z t30 up pi-a session=s",
	});
	io.now = () => new Date("2026-09-22T02:00:00Z");

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.equal(usage.runtime?.coverage, "partial");
	assert.equal(usage.usage_scope, "task_sessions");
	assert.equal(usage.runtime?.elapsed_ms, 14 * 3600_000);
	assert.equal(usage.runtime?.running_ms, undefined);
	assert.equal(usage.runtime?.stopped_ms, undefined);
});

test("down reports recorded tool failures without claiming task accuracy", () => {
	const io = fakeIo({
		...running,
		...sessions,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		[`read ${task}/logs/activity.jsonl`]: [
			JSON.stringify({ at: "2026-09-21T12:02:10Z", tool: "bash", ok: false, agent: "main" }),
			JSON.stringify({ at: "2026-09-21T12:02:20Z", tool: "read", ok: true, agent: "reviewer" }),
			JSON.stringify({ at: "2026-09-21T12:02:30Z", tool: "bash", ok: true, agent: "main" }),
		].join("\n"),
	});

	down("pi-a", {}, io);

	const usage = JSON.parse(io.files[`${task}/logs/usage.json`]);
	assert.deepEqual(usage.tools, { calls: 3, failed: 1, by_tool: { bash: { calls: 2, failed: 1 }, read: { calls: 1, failed: 0 } }, by_agent: { main: { calls: 2, failed: 1 }, reviewer: { calls: 1, failed: 0 } } });
	assert.equal(usage.accuracy, undefined);
	assert.equal(usage.tps, undefined);
});

test("down leaves claude's transcripts where the container wrote them", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{ name: "claude-a", agent: "claude", status: "running", workspaces: ["/r"] },
		],

		[`sbx exec claude-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
	});

	down("claude-a", {}, io);

	assert.ok(!io.calls.some((c) => c[0] === "sbx" && c[1] === "cp"));
	assert.ok(io.calls.some((c) => c.join(" ") === "sbx rm -f claude-a"));
});

test("down says so when pi never wrote a session", () => {
	const io = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
	});
	down("pi-a", {}, io);
	assert.ok(
		io.lines.some((l) => /pi-a: no session in .*pi-a\/logs\/sessions/.test(l)),
	);
	assert.ok(!io.calls.some((c) => c[0] === "write"));
	assert.ok(io.calls.some((c) => c[1] === "rm"));
});

test("down records the guest's peak, anon memory and high and oom counts beside usage.json before removing", () => {
	const io = fakeIo({
		...running,
		[`stat ${task}`]: { size: 0, mtime: new Date(0), dir: true },
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx exec pi-a cat /sys/fs/cgroup/docker/memory.peak /sys/fs/cgroup/docker/memory.stat /sys/fs/cgroup/docker/memory.events":
			"4241653760\nanon 3170893824\nfile 812646400\nanon_thp 0\nlow 0\nhigh 17\nmax 3\noom 1\noom_kill 1\noom_group_kill 0\n",
	});

	down("pi-a", {}, io);

	assert.deepEqual(JSON.parse(io.files[`${task}/logs/memory.json`]), {
		peakBytes: 4241653760,
		anonBytes: 3170893824,
		high: 17,
		oom: 1,
	});
	assert.ok(
		io.lines.includes(`pi-a: memory peak 4.0 GiB -> ${task}/logs/memory.json`),
		io.lines.join("\n"),
	);
	const order = io.calls.map((c) => c.join(" "));
	assert.ok(
		order.indexOf(`write ${task}/logs/memory.json`) <
			order.indexOf("sbx rm -f pi-a"),
	);
});

test("down removes a sandbox fleet never laid a task directory for, writing nothing", () => {
	const io = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx exec pi-a cat": "4241653760\nanon 3170893824\nhigh 17\noom 1\n",
	});

	down("pi-a", {}, io);

	assert.ok(!io.calls.some((c) => c[0] === "write"), io.calls.join("\n"));
	assert.deepEqual(io.calls.at(-1), ["sbx", "rm", "-f", "pi-a"]);
});

test("down retires the sandbox's forwarder key, so it opens no account afterwards", () => {
	const io = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx exec pi-a cat": "4241653760\nanon 3170893824\nhigh 17\noom 1\n",
		"read /home/me/.fleet/claude-accounts.json": JSON.stringify({
			default: "work",
			sandboxes: { "pi-a": { key: "fleet-a" }, "pi-b": { key: "fleet-b" } },
		}),
	});

	down("pi-a", {}, io);

	assert.deepEqual(Object.keys(JSON.parse(io.files["/home/me/.fleet/claude-accounts.json"]).sandboxes), ["pi-b"]);
});

test("down goes on without the guest's memory files and says so", () => {
	const io = fakeIo({
		...running,
		[`stat ${task}`]: { size: 0, mtime: new Date(0), dir: true },
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx exec pi-a cat": new Error(
			"sbx exec failed (1)\ncat: /sys/fs/cgroup/docker/memory.peak: No such file or directory",
		),
	});

	down("pi-a", {}, io);

	assert.equal(io.files[`${task}/logs/memory.json`], undefined);
	assert.ok(
		io.lines.some((l) =>
			/^pi-a: no memory recorded: cat: .*memory\.peak: No such file/.test(l),
		),
		io.lines.join("\n"),
	);
	assert.deepEqual(io.calls.at(-1), ["sbx", "rm", "-f", "pi-a"]);
});

test("down records no memory when the guest prints something other than numbers", () => {
	const io = fakeIo({
		...running,
		[`stat ${task}`]: { size: 0, mtime: new Date(0), dir: true },
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx exec pi-a cat": "max\n",
	});

	down("pi-a", {}, io);

	assert.equal(io.files[`${task}/logs/memory.json`], undefined);
	assert.ok(
		io.lines.includes(
			"pi-a: no memory recorded: peakBytes, anonBytes, high, oom unreadable in /sys/fs/cgroup/docker",
		),
		io.lines.join("\n"),
	);
});

test("down treats a failed secret cleanup after removal as a warning, and a failed removal as an error", () => {
	const gone = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx rm -f pi-a": new Error(
			"sbx rm failed (1)\nscoped secret cleanup failed: Keychain Error",
		),
	});
	let calls = 0;
	const ls = gone.sbx;
	gone.sbx = (args, opts) =>
		args[0] === "ls" && ++calls > 1
			? JSON.stringify([])
			: ls(args, opts);
	down("pi-a", {}, gone);
	assert.ok(
		gone.lines.some((l) => /removed, but sbx reported: .*Keychain/.test(l)),
	);

	const stuck = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		"sbx rm -f pi-a": new Error("sbx rm failed (1)\ncontainer busy"),
	});
	assert.throws(() => down("pi-a", {}, stuck), /container busy/);
});

test("down with --force skips the dirty and unlanded refusals", () => {
	const io = fakeIo({
		...running,
		"sbx exec pi-a sh -c": "web-1\t2\tabc",
		"git cat-file -e abc^{commit}": new Error("missing"),
	});
	down("pi-a", { force: true }, io);
	assert.ok(io.calls.some((c) => c[1] === "rm"));
});

test("down names an unknown container", () => {
	assert.throws(
		() => down("pi-nope", {}, fakeIo(running)),
		/no fleet container named pi-nope/,
	);
});

test("ls joins sbx, hc and git state", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{
				name: "pi-webapp-web-1",
				agent: "pi",
				status: "running",
				workspaces: ["/r"],
			},
			{ name: "pi-cv-x", agent: "pi", status: "stopped", workspaces: [] },
		],
		[`sbx exec pi-webapp-web-1 sh -c ${checkoutProbe}`]: "web-1\t1\tabc",
		...liveTerminals(["pi-webapp-web-1", "working"]),
	});
	assert.equal(
		ls(io),
		"pi-webapp-web-1  running  working  web-1  1 uncommitted\n  commits not counted: this clone has no origin/HEAD\npi-cv-x          stopped  stopped  ?",
	);
});

test("ls ends on a line for each listed container's Linear server that needs a login, and on nothing when it is ready", () => {
	const fixture = {
		"sbx ls --json": [{ name: "pi-webapp-web-1", agent: "pi", status: "stopped", workspaces: ["/r"] }],
		"git remote get-url origin": "git@github.com:acme/webapp.git",
		"read /root/host/repos.json": SAMPLE_PROFILES,
	};
	const expired = fakeIo({ ...fixture, "sbx mcp ls --json": [{ name: "linear-acme-readonly", status: "needs-auth" }, { name: "linear-other-readonly", status: "needs-auth" }] });
	const ready = fakeIo({ ...fixture, "sbx mcp ls --json": [{ name: "linear-acme-readonly", status: "needs-refresh" }] });

	const lines = ls(expired, "/root").split("\n");

	assert.equal(lines.length, 2);
	assert.match(lines[1], /^Linear server linear-acme-readonly needs a login, .*`sbx mcp auth linear-acme-readonly`/);
	assert.doesNotMatch(ls(ready, "/root"), /needs a login/);
});

test("ls on an sbx older than 0.48 names the version fleet needs", () => {
	const io = fakeIo({
		"sbx ls --json": { sandboxes: [{ name: "pi-a", agent: "pi", status: "running", workspaces: ["/r"] }] },

	});

	assert.throws(() => ls(io), /sbx 0\.48 or later/);
});

test("ls reads a one-entry manifest as the one-repository row it always printed", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{
				name: "pi-webapp-web-1",
				agent: "pi",
				status: "running",
				workspaces: ["/r"],
			},
		],
		"read /home/me/.fleet/config/fleet/pi-webapp-web-1.json": JSON.stringify({
			version: 1,
			task: "/home/me/.fleet/tasks/r/pi-webapp-web-1",
			repositories: [
				{
					repo: "/r",
					name: "acme/webapp",
					base: "main",
					baseSha: "1".repeat(40),
					branch: "web-1",
					workspace: "/r",
					served: "",
				},
			],
		}),
		[`sbx exec pi-webapp-web-1 sh -c ${checkoutProbe}`]: "web-1\t1\tabc",
		...liveTerminals(["pi-webapp-web-1", "working"]),
	});

	assert.equal(
		ls(io),
		"pi-webapp-web-1  running  working  web-1  1 uncommitted\n  commits not counted: this clone has no origin/HEAD",
	);
});

test("ls and peek report both private repositories with their own heads", () => {
	const apiWorkspace = "/tmp/fleet-repos/api";
	const manifest = {
		version: 1,
		task: "/home/me/.fleet/tasks/r/pi-a",
		repositories: [
			{
				repo: "/r",
				name: "acme/fe",
				branch: "task",
				base: "main",
				baseSha: "1".repeat(40),
				workspace: "/r",
				served: "",
			},
			{
				repo: "/api",
				name: "acme/api",
				branch: "task",
				base: "develop",
				baseSha: "2".repeat(40),
				workspace: apiWorkspace,
				served: "",
			},
		],
	};
	const io = fakeIo({
		...running,
		"read /home/me/.fleet/config/fleet/pi-a.json": JSON.stringify(manifest),
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: `task\t0\t${"3".repeat(40)}`,
		'sbx exec pi-a sh -c cd "$1" && printf': `task\t0\t${"3".repeat(40)}`,
		'sbx exec pi-a sh -c cd "$1" && printf "%s\\t%s\\t%s" "$(git branch --show-current)" "$(git status --porcelain | wc -l | tr -d " ")" "$(git rev-parse HEAD)" -- /tmp/fleet-repos/api': `task\t1\t${"4".repeat(40)}`,
	});

	const table = ls(io);
	assert.match(table, /acme\/fe.*3{40}/);
	assert.match(table, /acme\/api.*1 dirty.*4{40}/);
	assert.ok(
		io.calls.some(
			(call) => call[0] === "sbx" && call.join(" ").includes(apiWorkspace),
		),
	);
	const detail = peek("pi-a", io, 5);
	assert.match(detail, /acme\/fe task 0 dirty 3{40}/);
	assert.match(detail, /acme\/api task 1 dirty 4{40}/);
});

test("ls names the API when its checkout cannot be probed", () => {
	const io = fakeIo({
		...running,
		"read /home/me/.fleet/config/fleet/pi-a.json": JSON.stringify({
			version: 1,
			task: "/home/me/.fleet/tasks/r/pi-a",
			repositories: [
				{
					repo: "/r",
					name: "acme/fe",
					base: "main",
					baseSha: "1".repeat(40),
					branch: "task",
					workspace: "/r",
					served: "",
				},
				{
					repo: "/api",
					name: "acme/api",
					base: "develop",
					baseSha: "2".repeat(40),
					branch: "task",
					workspace: "/tmp/fleet-repos/api",
					served: "",
				},
			],
		}),
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: `task\t0\t${"3".repeat(40)}`,
	});
	const sbx = io.sbx;
	io.sbx = (args, opts) => {
		if (
			args[0] === "exec" &&
			args.at(-1) === "/tmp/fleet-repos/api" &&
			args[4]?.startsWith('cd "$1" && printf')
		)
			throw new Error("API checkout missing");
		return sbx(args, opts);
	};

	assert.match(ls(io), /pi-a\s+failed[\s\S]*acme\/api: API checkout missing/);
});

test("ls shows a running container's commits and asks GitHub nothing, even beside an old status.md", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{ name: "pi-a", agent: "pi", status: "running", workspaces: ["/r"] },
		],
		...liveTerminals(["pi-a", "idle"]),
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "task\t0\tabc",
		[`sbx exec pi-a sh -c ${commitsProbe}`]:
			"task\torigin/main\t2\t0\t 1 file changed, 4 insertions(+), 1 deletion(-)\tabc1234 add two",
		[`read ${task}/status.md`]: "status: blocked\nattention: owner decision\n",
		[`read ${task}/logs/activity.jsonl`]: JSON.stringify({
			at: "2026-09-16T09:30:00Z",
			tool: "bash",
			ok: true,
			agent: "main",
		}),
	});

	assert.equal(
		ls(io),
		"pi-a  running  idle     task  up 30m, silent 30m, 1 tool call, last bash\n  commits 2 since origin/main, 2 pushed, 0 unpushed, 1 file +4 -1, latest abc1234 add two",
	);
	assert.equal(io.calls.filter((c) => c[0] === "gh").length, 0);
});

test("ls prints a container whose sandbox fails as failed with its error, and lists the rest", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{ name: "pi-broken", agent: "pi", status: "running", workspaces: ["/r"] },
			{
				name: "pi-webapp-web-1",
				agent: "pi",
				status: "running",
				workspaces: ["/r"],
			},
		],
		[`sbx exec pi-broken sh -c ${checkoutProbe}`]: new Error(
			`sbx exec pi-broken sh -c cd "$WORKSPACE_DIR" && printf... failed (1)\ndocker daemon failed to start inside the sandbox`,
		),
		[`sbx exec pi-webapp-web-1 sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		...liveTerminals(["pi-broken", "idle"]),
	});

	assert.equal(
		ls(io),
		"pi-broken        failed   idle     ?\n  docker daemon failed to start inside the sandbox\npi-webapp-web-1  running  gone     web-1\n  commits not counted: this clone has no origin/HEAD",
	);
	assert.ok(
		!io.calls.some(
			(c) =>
				c.join(" ").startsWith("sbx exec pi-broken") &&
				!c.join(" ").includes("git branch --show-current"),
		),
	);
});

test("peek shows git state and the terminal tail, or says the tab is gone", () => {
	const io = fakeIo({
		...running,
		...liveTerminals("pi-a"),
		"sbx exec pi-a sh -c": " M a.ts\n---\nabc feat: x\n---\n 1 file changed",
		"hc read t2 --lines 5": "❯ waiting",
	});
	const out = peek("pi-a", io, 5);
	assert.match(out, /M a\.ts/);
	assert.match(out, /=== last 5 lines\n❯ waiting/);
	const gone = fakeIo({
		...running,
		"sbx exec pi-a sh -c": "clean",
	});
	assert.match(
		peek("pi-a", gone, 5),
		/no terminal for pi-a; the tab may still be coming up, or fleet start pi-a reopens it/,
	);
});

test("down probes a stopped container too, so its refusals still apply", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{ name: "pi-a", agent: "pi", status: "stopped", workspaces: ["/r"] },
		],

		"sbx exec pi-a sh -c": "web-1\t1\tabc",
	});
	assert.throws(() => down("pi-a", {}, io), /1 uncommitted/);
});

test("down passes a container whose head is already in the repo", () => {
	const io = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
	});
	down("pi-a", {}, io);
	assert.deepEqual(
		io.calls.find((c) => c[0] === "git"),
		["git", "/r", "cat-file", "-e", "abc^{commit}"],
	);
});

test("resolveSandbox finds the container by its name", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{
				name: "pi-webapp-frontend-ticket-123-fix-login-page",
				agent: "pi",
				status: "running",
				workspaces: [],
			},
		],
	});

	assert.equal(
		resolveSandbox("pi-webapp-frontend-ticket-123-fix-login-page", io).name,
		"pi-webapp-frontend-ticket-123-fix-login-page",
	);
});

test("exec runs a one-argument command line through the shell, argv untouched", () => {
	assert.equal(execScript(["pwd; echo hi"]), "pwd; echo hi");
	assert.equal(execScript(["yarn test --run"]), "yarn test --run");
	assert.equal(execScript(["git"]), 'exec "$@"');
	assert.equal(execScript(["git", "status", "--short"]), 'exec "$@"');

	const io = fakeIo();
	exec("pi-a", ["pwd; whoami"], io);
	assert.deepEqual(io.calls[0].slice(0, 5), ["sbx", "exec", "pi-a", "sh", "-c"]);
	assert.ok(
		String(io.calls[0][5]).endsWith("; pwd; whoami"),
		String(io.calls[0][5]),
	);
	assert.deepEqual(io.calls[0].slice(6), ["--", "pwd; whoami"]);
});

test("artifacts shows each task's files flat and folds its folders into one line each", () => {
	const root = "/home/me/.fleet/tasks/webapp";
	const t = `${root}/pi-webapp-web-1`;
	const file = (size: number, minutesAgo: number) => ({
		size,
		mtime: new Date(Date.UTC(2026, 8, 16, 10, 0 - minutesAgo)),
		dir: false,
	});
	const dir = { size: 96, mtime: new Date(0), dir: true };
	const io = fakeIo({
		[`list ${root}`]: ["pi-webapp-web-1", "runbook", "plan.md"],
		[`stat ${root}/plan.md`]: file(2048, 5),
		[`stat ${root}/runbook`]: dir,
		[`list ${root}/runbook`]: ["run.sh", "features"],
		[`stat ${root}/runbook/run.sh`]: file(300, 900),
		[`stat ${root}/runbook/features`]: dir,
		[`list ${root}/runbook/features`]: ["rmk.md"],
		[`stat ${root}/runbook/features/rmk.md`]: file(100, 900),
		[`stat ${t}`]: dir,
		[`list ${t}`]: ["status.md", "analysis.md", "review.md", "logs", "browser"],
		[`stat ${t}/status.md`]: file(200, 1),
		[`stat ${t}/analysis.md`]: file(800, 60),
		[`stat ${t}/review.md`]: file(3000, 30),
		[`stat ${t}/logs`]: dir,
		[`list ${t}/logs`]: ["usage.json", "sessions"],
		[`stat ${t}/logs/usage.json`]: file(5000, 1),
		[`stat ${t}/logs/sessions`]: dir,
		[`list ${t}/logs/sessions`]: ["s.jsonl"],
		[`stat ${t}/logs/sessions/s.jsonl`]: file(4_000_000, 1),
		[`stat ${t}/browser`]: dir,
		[`list ${t}/browser`]: ["20260921-1505"],
		[`stat ${t}/browser/20260921-1505`]: dir,
		[`list ${t}/browser/20260921-1505`]: ["report.md", "walk.webm"],
		[`stat ${t}/browser/20260921-1505/report.md`]: file(1000, 40),
		[`stat ${t}/browser/20260921-1505/walk.webm`]: file(9_000_000, 40),
	});

	assert.deepEqual(artifacts("/w/webapp", io).split("\n"), [
		root,
		"pi-webapp-web-1/",
		"  status.md           200B  1m ago",
		"  review.md             3K  30m ago",
		"  analysis.md         800B  1h ago",
		"  browser/          2 files  8.6M",
		"  logs/             2 files  3.8M",
		"runbook/          2 files  400B",
		"plan.md               2K  5m ago",
	]);
});

test("artifacts says so when the container left nothing", () => {
	assert.match(artifacts("/w/webapp", fakeIo()), /nothing left here yet/);
});

test("build renders the container seat into a stage and hands it to the shared build script", () => {
	const io = fakeIo({
		"list /root/rules": ["core.md"],
		"read /root/rules/core.md": "# Core\n\n- be exact\n",
		"read /root/sbx/container/sandbox.md": "# Container\n\n- a fresh rule\n",
		"read /root/agents/explorer.md": "---\nname: explorer\n---\n",
		"read /root/agents/researcher.md": "---\nname: researcher\n---\n",
		"read /root/agents/reviewer.md": "---\nname: reviewer\n---\n",
		"read /root/pi/profiles/models.json": JSON.stringify({
			seats: { host: { model: "p/m", thinking: "max" } },
		}),
		"read /root/pi/profiles/sbx.json": "{}",
		"read /root/sbx/container/toolchain.Dockerfile": "RUN install node\n",
		"read /root/pi/sbx/Dockerfile": "FROM base\n{{toolchain}}\n",
		"git log -1 --format=%h": "31e3d51",
		"git status --porcelain": "",
	});
	build("/root", undefined, io);

	const [run, script, name, image, stage] =
		io.calls.find((c) => c[0] === "run") ?? [];
	assert.deepEqual(
		[run, script, name, image],
		["run", "/root/sbx/build.sh", "pi", "my-pi:v1"],
	);
	assert.equal(io.calls.find((c) => c[0] === "run")?.[5], "/tmp/my-pi-v1.tar");
	assert.match(io.files[`${stage}/home/agent/AGENTS.md`] ?? "", /a fresh rule/);
	assert.equal(io.files["/home/me/.fleet/cache/pi/image-stamp"], "31e3d51\n");
});

test("build of a tag renders that worktree into its own image, tar and stamp, and leaves v1's stamp alone", () => {
	const io = fakeIo(
		{
			"list /variant/rules": ["core.md"],
			"read /variant/rules/core.md": "# Core\n\n- a variant rule\n",
			"read /variant/sbx/container/sandbox.md": "# Container\n",
			"read /variant/agents/explorer.md": "---\nname: explorer\n---\n",
			"read /variant/agents/researcher.md": "---\nname: researcher\n---\n",
			"read /variant/agents/reviewer.md": "---\nname: reviewer\n---\n",
			"read /variant/claude/CLAUDE.md": "Rules live in rules/.\n",
			"read /variant/sbx/container/toolchain.Dockerfile": "RUN install node\n",
			"read /variant/claude/sbx/Dockerfile": "FROM base\n{{toolchain}}\n",
			"git /variant log -1 --format=%h": "a1b2c3d",
			"git /variant status --porcelain": "",
			"read /home/me/.fleet/cache/claude/image-stamp": "31e3d51\n",
		},
		SEATS.claude,
	);

	build("/root", "claude", io, { tag: "x", source: "/variant" });

	const [, script, name, image, stage, tar] = io.calls.find((c) => c[0] === "run") ?? [];
	assert.deepEqual([script, name, image, tar], ["/root/sbx/build.sh", "claude", "my-claude:x", "/tmp/my-claude-x.tar"]);
	assert.match(io.files[`${stage}/home/rules/core.md`] ?? "", /a variant rule/);
	assert.equal(io.files["/home/me/.fleet/cache/claude/image-stamp-x"], "a1b2c3d\n");
	assert.equal(io.files["/home/me/.fleet/cache/claude/image-stamp"], undefined);
	assert.equal(io.read("/home/me/.fleet/cache/claude/image-stamp"), "31e3d51\n");
});

test("build from another checkout needs a tag, so v1 and its stamp stay this checkout's", () => {
	const io = fakeIo({}, SEATS.claude);

	assert.throws(() => build("/root", "claude", io, { source: "/variant" }), /--tag/);
	assert.ok(!io.calls.some((c) => c[0] === "run" || c[0] === "write"));
});

test("build from another checkout refuses uncommitted changes, naming the files, since a variant is one commit", () => {
	const io = fakeIo({ "git /variant status --porcelain": "M rules/core.md\n?? skills/new/SKILL.md" }, SEATS.claude);

	assert.throws(
		() => build("/root", "claude", io, { tag: "x", source: "/variant" }),
		(error: Error) =>
			/rules\/core\.md/.test(error.message) && /skills\/new\/SKILL\.md/.test(error.message) && /one commit/.test(error.message) && /ADR 017/.test(error.message),
	);
	assert.ok(!io.calls.some((c) => c[0] === "run" || c[0] === "write"));
});

test("both agent Dockerfiles select Docker-capable bases and request nested Docker", () => {
	const pi = readFileSync(
		new URL("../../pi/sbx/Dockerfile", import.meta.url),
		"utf8",
	);
	const claude = readFileSync(
		new URL("../../claude/sbx/Dockerfile", import.meta.url),
		"utf8",
	);

	assert.match(pi, /^FROM docker\/sandbox-templates:shell-docker$/m);
	assert.match(claude, /^FROM docker\/sandbox-templates:claude-code-docker$/m);
	for (const dockerfile of [pi, claude])
		assert.match(
			dockerfile,
			/^LABEL com\.docker\.sandboxes\.start-docker="true"$/m,
		);
});

test("exec streams what the container prints instead of swallowing it", () => {
	const io = fakeIo({ ...running, "sbx exec pi-a": "" });
	exec("pi-a", ["ls -la .env"], io);

	assert.equal(io.sbxOpts.at(-1)?.stream, true);
});

test("a name that matches no container says so, and names what is running", () => {
	const io = fakeIo(running);

	assert.equal(resolveSandbox("pi-a", io).name, "pi-a");
	assert.throws(
		() => resolveSandbox("envtest", io),
		/no fleet container named envtest[\s\S]*pi-a/,
	);
});

test("artifacts live beside the repo name, so they read the same after the container is gone", () => {
	const root = "/home/me/.fleet/tasks/webapp";
	const io = fakeIo({
		[`stat ${root}/note.md`]: {
			size: 12,
			mtime: new Date(Date.UTC(2026, 8, 16, 10, 0)),
			dir: false,
		},
		[`list ${root}`]: ["note.md"],
	});

	assert.match(artifacts("/w/webapp", io), /tasks\/webapp[\s\S]*note\.md/);
});

test("artifacts skips a manifest it cannot read and names it, listing the rest", () => {
	const root = "/home/me/.fleet/tasks/webapp";
	const io = fakeIo({
		"list /home/me/.fleet/config/fleet": ["pi-old.json"],
		"read /home/me/.fleet/config/fleet/pi-old.json": '{"version":1,"repositories":[{"repo":"/w/webapp"}]}',
		[`stat ${root}/note.md`]: {
			size: 12,
			mtime: new Date(Date.UTC(2026, 8, 16, 10, 0)),
			dir: false,
		},
		[`list ${root}`]: ["note.md"],
	});

	const listing = artifacts("/w/webapp", io);

	assert.match(listing, /note\.md/);
	assert.match(io.lines.join("\n"), /skipped .*pi-old\.json is not a fleet repository manifest/);
});

test("exec picks up the repo's own toolchain before running anything", () => {
	const io = fakeIo(running);
	exec("pi-a", ["yarn build"], io);
	const script = String(io.calls[0][5]);

	assert.match(script, /fnm-bash-env\.sh/);
	assert.ok(script.trimEnd().endsWith("yarn build"), script);
});

test("ls prints a container whose branch the host repo has never seen", () => {
	const task = "/home/me/.fleet/tasks/r/pi-a";
	const req = (at: string) =>
		JSON.stringify({
			type: "message",
			timestamp: at,
			message: {
				role: "assistant",
				model: "m",
				usage: {
					input: 10,
					output: 1,
					cacheRead: 0,
					cacheWrite: 0,
					cost: { total: 0.21 },
				},
				content: [],
			},
		});
	const io = fakeIo({
		...running,
		[`sbx exec pi-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
		[`list ${task}/logs/sessions`]: ["s1.jsonl"],
		[`stat ${task}/logs/sessions/s1.jsonl`]: {
			size: 10,
			mtime: new Date(0),
			dir: false,
		},
		[`read ${task}/logs/sessions/s1.jsonl`]: [
			req("2026-09-16T09:30:00Z"),
			req("2026-09-16T09:40:00Z"),
		].join("\n"),
		"git log": new Error(
			"git log --format=%h\t%cI --since=2026-09-16T09:30:00Z web-1 failed (128)\nfatal: ambiguous argument 'web-1': unknown revision or path not in the working tree.",
		),
		[`read ${task}/logs/activity.jsonl`]: [
			JSON.stringify({
				at: "2026-09-16T09:30:00Z",
				tool: "read",
				ok: true,
				agent: "main",
			}),
			JSON.stringify({
				at: "2026-09-16T09:52:00Z",
				tool: "bash",
				ok: false,
				agent: "main",
			}),
		].join("\n"),
	});

	const table = ls(io);

	assert.equal(
		table,
		"pi-a  running  gone     web-1  up 30m, silent 8m, 2 tool calls, last bash, 1 failed in a row, $0.42\n  commits not counted: this clone has no origin/HEAD",
	);
	assert.ok(!io.calls.some((c) => c[0] === "git" && c[2] === "log"));
});

test("ls prices a claude container from the transcripts it writes into its task directory", () => {
	const claudeTask = "/home/me/.fleet/tasks/r/claude-a";
	const io = fakeIo(
		{
			"sbx ls --json": [
				{
					name: "claude-a",
					agent: "claude",
					status: "running",
					workspaces: ["/r"],
				},
			],
			...liveTerminals(["claude-a", "working"]),
			[`sbx exec claude-a sh -c ${checkoutProbe}`]: "web-1\t0\tabc",
			[`list ${claudeTask}/logs/sessions`]: ["projects"],
			[`stat ${claudeTask}/logs/sessions/projects`]: { size: 0, mtime: new Date(0), dir: true },
			[`list ${claudeTask}/logs/sessions/projects`]: ["s1.jsonl"],
			[`stat ${claudeTask}/logs/sessions/projects/s1.jsonl`]: { size: 10, mtime: new Date(0), dir: false },
			[`read ${claudeTask}/logs/sessions/projects/s1.jsonl`]: request("2026-09-16T09:30:00Z", 0),
			[`read ${claudeTask}/logs/activity.jsonl`]: JSON.stringify({
				at: "2026-09-16T09:59:00Z",
				tool: "Edit",
				ok: true,
				agent: "main",
			}),
		},
		SEATS.claude,
	);

	assert.equal(
		ls(io),
		"claude-a  running  working  web-1  up 1m, silent 1m, 1 tool call, last Edit, $0.01\n  commits not counted: this clone has no origin/HEAD",
	);
	assert.ok(!io.calls.some((c) => c[0] === "sbx" && c[3] === "node"));
});

test("ls still prices a stopped pi container from the sessions it wrote", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{ name: "pi-a", agent: "pi", status: "stopped", workspaces: ["/r"] },
		],

		[`list ${task}/logs/sessions`]: ["s1.jsonl"],
		[`stat ${task}/logs/sessions/s1.jsonl`]: {
			size: 10,
			mtime: new Date(0),
			dir: false,
		},
		[`read ${task}/logs/sessions/s1.jsonl`]: request("2026-09-16T09:30:00Z", 0),
	});

	assert.equal(ls(io), "pi-a  stopped  stopped  ?  $0.01");
	assert.ok(!io.calls.some((c) => c[0] === "sbx" && c[1] === "exec"));
});

test("ls keeps a stopped two-repo sandbox asleep", () => {
	const io = fakeIo({
		"sbx ls --json": [
			{ name: "pi-a", agent: "pi", status: "stopped", workspaces: ["/r"] },
		],

		"read /home/me/.fleet/config/fleet/pi-a.json": JSON.stringify({
			version: 1,
			task: "/home/me/.fleet/tasks/r/pi-a",
			repositories: [
				{
					repo: "/r",
					name: "acme/one",
					base: "main",
					baseSha: "1".repeat(40),
					branch: "task",
					workspace: "/r",
					served: "",
				},
				{
					repo: "/api",
					name: "acme/two",
					base: "develop",
					baseSha: "2".repeat(40),
					branch: "task",
					workspace: "/tmp/fleet-repos/api",
					served: "",
				},
			],
		}),
	});

	const table = ls(io);
	assert.match(table, /pi-a\s+stopped\s+stopped\s+\?/);
	assert.match(table, /acme\/one task \? dirty 1{40} \(last known\)/);
	assert.match(table, /acme\/two task \? dirty 2{40} \(last known\)/);
	assert.equal(io.calls.filter((c) => c[0] === "sbx" && c[1] === "exec").length, 0);
});
