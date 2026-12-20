import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = new URL("../../sbx/container/ci-wait.sh", import.meta.url)
	.pathname;
const sha = "a".repeat(40);

function ciWait(
	gh: {
		head?: string;
		pending: string;
		total: string;
		ran?: string;
		state: string;
		contexts?: string;
		failedReads?: number;
		interval?: string;
		mergeable?: string;
		summary?: string;
		reviews?: string;
		hint?: boolean;
		laterReads?: { pending: string; total: string };
	},
	...args: string[]
) {
	const bin = mkdtempSync(join(tmpdir(), "ci-wait-"));
	writeFileSync(
		join(bin, "gh"),
		`#!/usr/bin/env bash
case "$*" in
  *"issues/7/comments"*) printf '${gh.summary ?? ""}' ;;
  *"pulls/7/reviews"*) printf '${gh.reviews ?? ""}' ;;
  *"pulls/7 --jq .head.sha"*) ${gh.hint ? `printf 'hint: if you need to wait for this pull request, use this instead of polling:\\n    gh event listen --resource x\\n  - It prints the first event.\\n' >&2; ` : ""}echo '${gh.head ?? sha}' ;;
  *"pulls/7 --jq .mergeable_state"*) echo '${gh.mergeable ?? "clean"}' ;;
  *"run list"*"conclusion --jq"*) echo '${gh.ran ?? gh.total}' ;;
  *"run list"*"select"*)
    n=$(( $(cat "${bin}/reads" 2>/dev/null || echo 0) + 1 )); echo "$n" > "${bin}/reads"
    if (( n <= ${gh.failedReads ?? 0} )); then echo 'failed to get runs: EOF' >&2; exit 1; fi
    if (( n > 1 )) && [[ -n '${gh.laterReads?.pending ?? ""}' ]]; then echo '${gh.laterReads?.pending}'; else echo '${gh.pending}'; fi ;;
  *"run list"*"--jq length"*)
    if (( $(cat "${bin}/reads" 2>/dev/null || echo 0) > 1 )) && [[ -n '${gh.laterReads?.total ?? ""}' ]]; then echo '${gh.laterReads?.total}'; else echo '${gh.total}'; fi ;;
  *"run list"*) echo '[]' ;;
  *"--jq .state"*) echo '${gh.state}' ;;
  *"--jq .total_count"*) echo '${gh.contexts ?? "1"}' ;;
  *) echo '{}' ;;
esac
`,
	);
	chmodSync(join(bin, "gh"), 0o755);
	const run = spawnSync("bash", [script, "o/r", "7", ...args], {
		encoding: "utf8",
		env: {
			...process.env,
			PATH: `${bin}:${process.env.PATH}`,
			CI_WAIT_INTERVAL: gh.interval ?? "0",
		},
		timeout: 10_000,
	});
	return { status: run.status, out: run.stdout + run.stderr };
}

test("settled runs end the wait green once a second read agrees", () => {
	const run = ciWait({ pending: "0", total: "2", state: "success" });

	assert.equal(run.status, 0);
	assert.match(run.out, /read 2\/20: 0 of 2 runs pending, status success/);
	assert.doesNotMatch(run.out, /read 3\//);
});

test("runs a label starts after the first read keep the wait going", () => {
	const run = ciWait({ pending: "0", total: "5", state: "success", laterReads: { pending: "3", total: "8" } });

	assert.equal(run.status, 1);
	assert.match(run.out, /read 2\/20: 3 of 8 runs pending/);
	assert.match(run.out, /still pending after 20 reads/);
});

test("a requested coderabbit review keeps the wait going through a paused note", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${"b".repeat(40)} review-paused` }, "--review-requested");

	assert.equal(run.status, 1);
	assert.match(run.out, /read 20\/20: 0 of 2 runs pending, status pending, 0 statuses, coderabbit review-paused/);
	assert.doesNotMatch(run.out, /ends without its review/);
});

test("a requested coderabbit review ends the wait once coderabbit reviews the head", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${"b".repeat(40)} review-paused`, reviews: `${sha}\\n` }, "--review-requested");

	assert.equal(run.status, 0);
});

test("runs still pending after the last read are a finding", () => {
	const run = ciWait({ pending: "1", total: "2", state: "pending" });

	assert.equal(run.status, 1);
	assert.match(run.out, /read 20\/20: 1 of 2 runs pending, status pending/);
	assert.match(run.out, /still pending after 20 reads/);
});

test("a caller cannot shorten the round with an extra argument", () => {
	const run = ciWait({ pending: "1", total: "2", state: "pending" }, "1");

	assert.equal(run.status, 2);
	assert.match(run.out, /usage: ci-wait/);
	assert.doesNotMatch(run.out, /head |read 1/);
});

test("settled runs with no commit status end the wait green", () => {
	const run = ciWait({ pending: "0", total: "1", state: "pending", contexts: "0" });

	assert.equal(run.status, 0);
	assert.match(run.out, /read 1\/20: 0 of 1 runs pending, status pending, 0 statuses/);
});

test("a commit status still pending keeps waiting", () => {
	const run = ciWait({ pending: "0", total: "1", state: "pending", contexts: "1" });

	assert.equal(run.status, 1);
});

test("coderabbit not done with the head keeps waiting after ci settles", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${"b".repeat(40)} pending`, reviews: `${"b".repeat(40)}\\n` });

	assert.equal(run.status, 1);
	assert.match(run.out, /read 20\/20: 0 of 2 runs pending, status pending, 0 statuses, coderabbit pending/);
});

test("a coderabbit review in progress keeps waiting after ci settles", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${"b".repeat(40)} reviewing` });

	assert.equal(run.status, 1);
});

test("a coderabbit summary of the head ends the wait", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${sha} pending` });

	assert.equal(run.status, 0);
});

test("a coderabbit review of the head ends the wait while its summary lags", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${"b".repeat(40)} pending`, reviews: `${sha}\\n` });

	assert.equal(run.status, 0);
});

test("coderabbit paused ends the wait without its review", () => {
	const run = ciWait({ pending: "0", total: "2", state: "pending", contexts: "0", summary: `${"b".repeat(40)} review-paused` });

	assert.equal(run.status, 0);
	assert.match(run.out, new RegExp(`coderabbit review-paused, so this wait ends without its review of ${sha}`));
});

test("every run skipped ends the wait on the third read once coderabbit is done, saying no check ran", () => {
	const run = ciWait({ pending: "0", total: "2", ran: "0", state: "pending", contexts: "0", summary: `${sha} pending` });

	assert.equal(run.status, 0);
	assert.match(run.out, /read 3\/20/);
	assert.doesNotMatch(run.out, /read 4\//);
	assert.match(run.out, new RegExp(`no check ran on ${sha}: every run was skipped`));
});

test("every run skipped keeps waiting while coderabbit reviews", () => {
	const run = ciWait({ pending: "0", total: "2", ran: "0", state: "pending", contexts: "0", summary: `${"b".repeat(40)} reviewing` });

	assert.equal(run.status, 1);
});

test("no run registered ends the wait on the third read once coderabbit is done", () => {
	const run = ciWait({ pending: "0", total: "0", state: "pending", contexts: "0", summary: `${sha} pending` });

	assert.equal(run.status, 0);
	assert.match(run.out, /read 3\/20/);
	assert.doesNotMatch(run.out, /read 4\//);
	assert.match(run.out, new RegExp(`no run registered on ${sha}`));
});

test("no runs registered yet keeps waiting", () => {
	const run = ciWait({ pending: "0", total: "0", state: "success" });

	assert.equal(run.status, 1);
});

test("a head that conflicts with its base ends the wait, since no run will start", () => {
	const run = ciWait({ pending: "0", total: "0", state: "pending", contexts: "0", mergeable: "dirty" });

	assert.equal(run.status, 3);
	assert.match(run.out, /conflicts with its base/);
	assert.doesNotMatch(run.out, /read 2\//);
});

test("the first read comes before the first sleep", () => {
	const run = ciWait({ pending: "0", total: "0", state: "pending", contexts: "0", mergeable: "dirty", interval: "60" });

	assert.equal(run.status, 3);
	assert.match(run.out, /read 1\/20/);
});

test("a read lost to the network is read again", () => {
	const run = ciWait({ pending: "0", total: "2", state: "success", failedReads: 2 });

	assert.equal(run.status, 0);
	assert.match(run.out, /read 3\/20: 0 of 2 runs pending, status success/);
});

test("three failed reads in a row stop the wait", () => {
	const run = ciWait({ pending: "0", total: "2", state: "success", failedReads: 3 });

	assert.equal(run.status, 2);
	assert.match(run.out, /read failed, stop waiting/);
	assert.doesNotMatch(run.out, /read 4\//);
});

test("an error body instead of a count stops the wait", () => {
	const run = ciWait({ pending: '{"message":"Bad credentials"}', total: "2", state: "success" });

	assert.equal(run.status, 2);
	assert.match(run.out, /read failed, stop waiting/);
});

test("a short head sha stops before the first read", () => {
	const run = ciWait({ head: "abc1234", pending: "0", total: "2", state: "success" });

	assert.equal(run.status, 2);
	assert.match(run.out, /head read failed/);
});

test("gh's polling hint stays out of the wait's output, and a failed read still shows", () => {
	const run = ciWait({ pending: "0", total: "2", state: "success", hint: true, failedReads: 1 });

	assert.equal(run.status, 0);
	assert.doesNotMatch(run.out, /hint:|event listen|prints the first event/);
	assert.match(run.out, /failed to get runs: EOF/);
});
