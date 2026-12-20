import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = new URL("../../sbx/container/reply-threads.sh", import.meta.url).pathname;

function setup(gh: { lost?: string; pending?: string } = {}) {
	const dir = mkdtempSync(join(tmpdir(), "reply-threads-"));
	const bin = join(dir, "bin");
	const answers = join(dir, "answers");
	spawnSync("mkdir", ["-p", bin, answers]);
	writeFileSync(
		join(bin, "gh"),
		`#!/usr/bin/env bash
log="${dir}/calls"
args="$*"
if [[ "$args" == *"addPullRequestReviewThreadReply"* ]]; then
  thread="" body=""
  while [[ $# -gt 0 ]]; do
    case "$1" in thread=*) thread="\${1#thread=}" ;; body=*) body="\${1#body=}" ;; esac
    shift
  done
  printf 'reply %s %s|\n' "$thread" "$body" >> "$log"
  if [[ "$thread" == '${gh.lost ?? ""}' ]]; then exit 0; fi
  echo "https://github.com/o/r/pull/7#discussion_r$RANDOM"
elif [[ "$args" == *"states: PENDING"* ]]; then
  printf '%s' '${gh.pending ?? ""}'
else
  echo "unexpected gh $args" >&2; exit 99
fi
`,
	);
	chmodSync(join(bin, "gh"), 0o755);
	const run = (replies: Record<string, string>) => {
		for (const [file, body] of Object.entries(replies)) writeFileSync(join(answers, file), body);
		const before = calls().length;
		const result = spawnSync("bash", [script, "o/r", "7", answers], {
			encoding: "utf8",
			env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
			input: "stdin a loop would swallow\n",
			timeout: 10_000,
		});
		return { status: result.status, out: result.stdout + result.stderr, calls: calls().slice(before) };
	};
	const calls = () => {
		try {
			return readFileSync(join(dir, "calls"), "utf8").trim().split("\n").filter(Boolean);
		} catch {
			return [];
		}
	};
	return run;
}

function replyThreads(replies: Record<string, string>, gh: { lost?: string; pending?: string } = {}) {
	return setup(gh)(replies);
}

test("every answer goes out with its link, and each follow-up only after all answers", () => {
	const run = replyThreads({
		"PRRT_a.md": "fixed: the guard now rejects the order\n",
		"PRRT_a.then.md": "@coderabbitai resolve\n",
		"PRRT_b.md": "rejected: the importer validates it first",
	});

	assert.equal(run.status, 0, run.out);
	assert.deepEqual(run.calls, [
		"reply PRRT_a fixed: the guard now rejects the order|",
		"reply PRRT_b rejected: the importer validates it first|",
		"reply PRRT_a @coderabbitai resolve|",
	]);
	assert.match(run.out, /PRRT_a answered https:\/\/github\.com\/o\/r\/pull\/7#discussion_r\d+/);
	assert.match(run.out, /PRRT_b answered https:/);
});

test("a reply that comes back without a link fails the run, names its thread and holds back its follow-up", () => {
	const run = replyThreads({ "PRRT_a.md": "fixed", "PRRT_b.md": "rejected", "PRRT_b.then.md": "@coderabbitai resolve" }, { lost: "PRRT_b" });

	assert.equal(run.status, 1);
	assert.match(run.out, /PRRT_b not posted/);
	assert.match(run.out, /PRRT_a answered https:/);
	assert.equal(run.calls.filter((call) => call.startsWith("reply PRRT_b ")).length, 1, run.calls.join("\n"));
});

test("a second run posts only what the first did not, so answers written later go out once", () => {
	const run = setup({ lost: "PRRT_b" });
	run({ "PRRT_a.md": "rejected: no caller passes null", "PRRT_b.md": "fixed in abc1234", "PRRT_b.then.md": "@coderabbitai resolve" });

	const again = run({ "PRRT_c.md": "fixed in def5678" });

	assert.deepEqual(again.calls, [
		"reply PRRT_b fixed in abc1234|",
		"reply PRRT_c fixed in def5678|",
	]);
	assert.match(again.out, /PRRT_b not posted/);
});

test("a pending review left on the pull request fails the run, since nobody else sees its comments", () => {
	const run = replyThreads({ "PRRT_a.md": "fixed" }, { pending: "PRR_9 30" });

	assert.equal(run.status, 1);
	assert.match(run.out, /pending review PRR_9 holds 30 comments/);
});

test("a directory with no answers is a usage error", () => {
	const run = replyThreads({});

	assert.equal(run.status, 2);
	assert.match(run.out, /no <thread id>\.md/);
});
