import assert from "node:assert/strict";
import { test } from "node:test";
import { eventAgents, leftInTerminal, lifecycle, logEvent, runtimeOf } from "./events.ts";
import { fakeIo } from "./fake-io.ts";
import { SEATS } from "../harness.ts";
import { realIo } from "./io.ts";

test("new up and steer events carry the invoking Pi session", () => {
	const io = Object.assign(fakeIo(), { sessionId: "session-a" });

	logEvent(io, "steer", "webapp-web-1", 'zrób "x"');
	logEvent(io, "up", "webapp-web-2");

	assert.deepEqual(io.calls, [
		["append", "/home/me/.fleet/tasks/fleet-events.log", '2026-09-16T10:00:00.000Z t1 steer webapp-web-1 session=session-a "zrób \\"x\\""'],
		["append", "/home/me/.fleet/tasks/fleet-events.log", "2026-09-16T10:00:00.000Z t1 up webapp-web-2 session=session-a"],
	]);
});

test("runtime sums several stops without counting a repeated stop twice", () => {
	const log = [
		"2026-09-16T10:00:00Z t30 created worker session=a runtime=1",
		"2026-09-16T10:10:00Z t30 stop worker session=a",
		"2026-09-16T10:20:00Z t30 stop worker session=a",
		"2026-09-16T10:40:00Z t30 start worker session=a",
		"2026-09-16T10:45:00Z t30 stop worker session=a",
		"2026-09-16T10:50:00Z t30 start worker session=a",
	].join("\n");

	const runtime = runtimeOf(log, "worker", new Date("2026-09-16T11:00:00Z"));

	assert.equal(runtime.coverage, "complete");
	assert.equal(runtime.elapsed_ms, 60 * 60_000);
	assert.equal(runtime.stopped_ms, 35 * 60_000);
	assert.equal(runtime.running_ms, 25 * 60_000);
	assert.equal(runtime.stop_count, 2);
	assert.equal(runtime.restart_count, 2);
});

test("runtime follows the latest creation rather than a previous container", () => {
	const log = [
		"2026-09-16T09:00:00Z t30 created worker session=a runtime=1",
		"2026-09-16T09:30:00Z t30 down worker session=a",
		"2026-09-16T10:00:00Z t30 created worker session=b runtime=1",
		"2026-09-16T10:10:00Z t30 stop another-worker session=b",
		"2026-09-16T12:00:00Z t30 stop worker session=b",
	].join("\n");

	const runtime = runtimeOf(log, "worker", new Date("2026-09-16T11:00:00Z"));

	assert.equal(runtime.coverage, "complete");
	assert.equal(runtime.elapsed_ms, 60 * 60_000);
	assert.equal(runtime.stopped_ms, 0);
	assert.equal(runtime.started_at, "2026-09-16T10:00:00Z");
});

test("an unmatched start leaves runtime coverage partial", () => {
	const log = [
		"2026-09-16T10:00:00Z t30 created worker session=a runtime=1",
		"2026-09-16T10:30:00Z t30 start worker session=a",
	].join("\n");

	const runtime = runtimeOf(log, "worker", new Date("2026-09-16T11:00:00Z"));

	assert.equal(runtime.coverage, "partial");
	assert.equal(runtime.running_ms, undefined);
	assert.equal(runtime.stopped_ms, undefined);
});

test("a missing creation leaves runtime unavailable", () => {
	const runtime = runtimeOf("not an event", "worker", new Date("2026-09-16T11:00:00Z"));

	assert.equal(runtime.coverage, "unavailable");
	assert.equal(runtime.elapsed_ms, undefined);
	assert.equal(runtime.running_ms, undefined);
});

test("the session that starts a stopped container owns it, and a stop changes no ownership", () => {
	const log = [
		"2026-09-16T10:00:00Z t30 created worker session=a runtime=1",
		"2026-09-16T10:00:01Z t30 up worker session=a",
		"2026-09-16T10:30:00Z t31 stop worker session=b",
		"2026-09-16T11:00:00Z - start worker session=c",
	].join("\n");

	assert.deepEqual(eventAgents(log, "a"), ["worker"]);
	assert.deepEqual(eventAgents(log, "b"), []);
	assert.deepEqual(eventAgents(log, "c"), ["worker"]);
	assert.deepEqual([...lifecycle(log).closed.keys()], []);
});

test("two Pi sessions sharing a pane only adopt their own events", () => {
	const a = Object.assign(fakeIo(), { sessionId: "session-a" });
	const b = Object.assign(fakeIo(), { sessionId: "session-b" });
	logEvent(a, "up", "worker-a");
	logEvent(a, "steer", "worker-a", "continue");
	logEvent(b, "steer", "worker-b", "continue");
	const log = [...a.calls, ...b.calls].map((call) => call[2]).join("\n");

	assert.deepEqual(eventAgents(log, "session-a"), ["worker-a"]);
	assert.deepEqual(eventAgents(log, "session-b"), ["worker-b"]);
	assert.deepEqual(eventAgents(log, ""), []);
});

test("legacy and ownerless events never cause automatic watching", () => {
	const log = [
		"2026-09-16T10:00:00.000Z t30 up worker-a",
		'2026-09-16T10:01:00.000Z t30 steer worker-b "continue"',
		"2026-09-16T10:02:00.000Z t30 up worker-c session=",
		"not a line",
	].join("\n");

	assert.deepEqual(eventAgents(log, "t30"), []);
	assert.deepEqual(eventAgents(log, ""), []);
});

test("the shell Pi session id reaches event logging", (t) => {
	const previous = process.env.PI_SESSION_ID;
	process.env.PI_SESSION_ID = "shell-session";
	t.after(() => { if (previous === undefined) delete process.env.PI_SESSION_ID; else process.env.PI_SESSION_ID = previous; });
	const io = realIo("/home/me", SEATS.pi);
	const append = t.mock.method(io, "append", (_path: string, _line: string) => {});

	logEvent(io, "up", "worker-a");

	assert.match(append.mock.calls[0].arguments[1], / session=shell-session$/);
});

test("a claude host outside Herdr app logs its Claude Code session id", (t) => {
	const previous = { session: process.env.CLAUDE_CODE_SESSION_ID, pane: process.env.HC_TERMINAL_ID };
	process.env.CLAUDE_CODE_SESSION_ID = "claude-session";
	delete process.env.HC_TERMINAL_ID;
	t.after(() => {
		for (const [name, value] of [["CLAUDE_CODE_SESSION_ID", previous.session], ["HC_TERMINAL_ID", previous.pane]] as const)
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
	});
	const io = realIo("/home/me", SEATS.claude);
	const append = t.mock.method(io, "append", (_path: string, _line: string) => {});

	logEvent(io, "start", "worker-a");

	assert.match(append.mock.calls[0].arguments[1], / - start worker-a session=claude-session$/);
});

test("a harness that watches through its CLI logs events in its writable fleet cache", () => {
	const io = fakeIo({}, SEATS.claude);

	logEvent(io, "down", "worker-a");

	assert.deepEqual(io.calls, [["append", "/home/me/.fleet/tasks/fleet-events.log", "2026-09-16T10:00:00.000Z t1 down worker-a session="]]);
});

test("a container taken down is closed until it comes up again", () => {
	const log = [
		"2026-09-16T10:00:00.000Z t30 up worker-a session=s",
		'2026-09-16T10:01:00.000Z t30 steer worker-a session=s "go"',
		"2026-09-16T10:02:00.000Z t30 down worker-a session=s",
		"2026-09-16T10:03:00.000Z t30 down worker-b session=s",
		"2026-09-16T10:04:00.000Z t30 up worker-b session=s",
	].join("\n");

	const { closed, steered } = lifecycle(log);

	assert.deepEqual([...closed.keys()], ["worker-a"]);
	assert.equal(steered.get("worker-a"), "2026-09-16T10:01:00.000Z");
	assert.deepEqual(eventAgents(log, "s"), ["worker-b"]);
});

test("a Pi session keeps a container it put up after another session steers it, until it is taken down", () => {
	const log = [
		"2026-09-16T10:00:00.000Z t30 up worker-a session=session-a",
		'2026-09-16T10:01:00.000Z t31 steer worker-a session=session-b "go"',
		"2026-09-16T10:02:00.000Z t30 up worker-b session=session-a",
		"2026-09-16T10:03:00.000Z t31 down worker-b session=session-b",
	].join("\n");

	assert.deepEqual(eventAgents(log, "session-a"), ["worker-a"]);
	assert.deepEqual(eventAgents(log, "session-b"), ["worker-a"]);
});

test("a session learns which open containers another session last touched from its terminal", () => {
	const log = [
		"2026-11-24T13:53:06.000Z t78 up worker-left session=old",
		'2026-11-24T14:24:18.000Z t78 steer worker-left session=old "go"',
		"2026-11-24T14:25:00.000Z t78 up worker-closed session=old",
		"2026-11-24T14:26:00.000Z t78 down worker-closed session=old",
		"2026-11-24T14:27:00.000Z t78 up worker-moved session=old",
		'2026-11-24T14:28:00.000Z t90 steer worker-moved session=other "go"',
		"2026-11-24T14:29:00.000Z t78 up worker-mine session=new",
		"2026-11-24T14:30:00.000Z - up worker-outside session=old",
	].join("\n");

	assert.deepEqual(leftInTerminal(log, "t78", "new"), ["worker-left"]);
	assert.deepEqual(leftInTerminal(log, "-", "new"), []);
	assert.deepEqual(leftInTerminal(log, "t78", undefined), []);
});
