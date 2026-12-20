import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const jscpd = { skip: spawnSync("jscpd", ["--version"]).status === 0 ? false : "jscpd is not on PATH" };

const script = resolve(import.meta.dirname, "../../skills/shared/two-axis-review/scripts/clone-scan.sh");

const shared = [
	"export function total(items: { price: number; qty: number; discount?: number }[]): number {",
	"  let sum = 0;",
	"  for (const item of items) {",
	"    if (item.qty > 0 && item.price > 0) {",
	"      const discount = item.discount ?? 0;",
	"      sum += (item.price - discount) * item.qty;",
	"    }",
	"  }",
	"  return Math.round(sum * 100) / 100;",
	"}",
	"",
].join("\n");

function repository(t: { after: (fn: () => void) => void }) {
	const dir = mkdtempSync(join(tmpdir(), "clone-scan-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
	git("init", "-q");
	git("config", "user.email", "test@example.invalid");
	git("config", "user.name", "test");
	git("config", "commit.gpgsign", "false");
	mkdirSync(join(dir, "packages/money"), { recursive: true });
	writeFileSync(join(dir, "packages/money/total.ts"), shared);
	git("add", ".");
	git("commit", "-qm", "chore: base");
	mkdirSync(join(dir, "apps/cart"), { recursive: true });
	writeFileSync(join(dir, "apps/cart/sum.ts"), shared.replace("total", "cartTotal"));
	git("add", ".");
	git("commit", "-qm", "feat: cart");
	return dir;
}

function scan(dir: string, ...roots: string[]) {
	const report = join(dir, "evidence");
	const run = spawnSync("bash", [script, "HEAD~1...HEAD", report, ...roots], { cwd: dir, encoding: "utf8", timeout: 60_000 });
	return { status: run.status, out: run.stdout + run.stderr, clones: readFileSync(join(report, "clones.txt"), "utf8") };
}

test("a scan narrowed to several roots keeps the clone pair the change added", jscpd, (t) => {
	const dir = repository(t);

	const run = scan(dir, "apps", "packages");

	assert.equal(run.status, 0, run.out);
	assert.match(run.clones, /apps\/cart\/sum\.ts:\d+-\d+ ~ packages\/money\/total\.ts:\d+-\d+|packages\/money\/total\.ts:\d+-\d+ ~ apps\/cart\/sum\.ts:\d+-\d+/);
});

test("a scan of the whole repository keeps the same pair", jscpd, (t) => {
	const dir = repository(t);

	const run = scan(dir);

	assert.equal(run.status, 0, run.out);
	assert.match(run.clones, /apps\/cart\/sum\.ts/);
});

test("a root outside the repository is refused before jscpd runs", (t) => {
	const dir = repository(t);

	const run = spawnSync("bash", [script, "HEAD~1...HEAD", join(dir, "evidence"), "../elsewhere"], { cwd: dir, encoding: "utf8" });

	assert.equal(run.status, 2);
	assert.match(run.stdout + run.stderr, /root/);
});
