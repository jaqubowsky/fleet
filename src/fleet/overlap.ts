import { checkouts, withoutTerminalControls } from "./checkout.ts";
import type { Io } from "./io.ts";
import { repositoryManifest } from "./repositories.ts";
import { sandboxes } from "./status.ts";

type Change = { status: string; path: string };

export const CHANGED_FILES_PROBE = String.raw`
const { execFileSync } = require('node:child_process');
const { workspace, base: requestedBase } = JSON.parse(process.argv[1]);
process.chdir(workspace || process.env.WORKSPACE_DIR);
const git = args => execFileSync('git', ['--no-pager', '-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const target = requestedBase || git(['symbolic-ref', 'refs/remotes/origin/HEAD']).trim();
const base = git(['merge-base', target, 'HEAD']).trim();
const names = git(['diff', '--no-renames', '--name-status', '-z', base, '--']).split('\0');
const files = [];
for (let i = 0; i + 1 < names.length; i += 2) files.push({ status: names[i], path: names[i + 1] });
for (const path of git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean)) files.push({ status: '?', path });
files.sort((a, b) => a.path.localeCompare(b.path));
process.stdout.write(JSON.stringify(files));
`;

const NUMBERED = /^(\d+)[-_.]/;

function numberedName(path: string): { key: string; name: string } | undefined {
	const segments = path.split("/");
	const at = segments.findIndex(segment => NUMBERED.test(segment));
	if (at < 0) return undefined;
	return { key: [...segments.slice(0, at), segments[at].match(NUMBERED)![1]].join("/"), name: segments[at] };
}

function changesOf(sandbox: string, repo: string, io: Io): Change[] {
	const at = repositoryManifest(sandbox, io)?.repositories.findIndex(r => r.repo === repo) ?? -1;
	const read = checkouts(sandbox, io)?.[at];
	if (!read) return [];
	const text = io.sbx(["exec", sandbox, "node", "-e", CHANGED_FILES_PROBE, JSON.stringify({ workspace: read.workspace, base: read.base })], { quiet: true, timeoutMs: 15_000 });
	return JSON.parse(withoutTerminalControls(text)) as Change[];
}

function table(rows: [string, string][]): string[] {
	const width = Math.max(...rows.map(([left]) => left.length));
	return rows.map(([left, right]) => `${left.padEnd(width)}  ${right}`);
}

export function overlap(repo: string, io: Io): string {
	const tasks = sandboxes(io)
		.filter(s => s.status === "running" && repositoryManifest(s.name, io)?.repositories.some(r => r.repo === repo))
		.map(s => ({ sandbox: s.name, changes: changesOf(s.name, repo, io) }));
	const files = new Map<string, string[]>();
	const numbers = new Map<string, Map<string, string>>();
	for (const { sandbox, changes } of tasks) {
		for (const { status, path } of changes) {
			files.set(path, [...(files.get(path) ?? []), sandbox]);
			const numbered = status === "A" || status === "?" ? numberedName(path) : undefined;
			if (!numbered) continue;
			const holders = numbers.get(numbered.key) ?? new Map<string, string>();
			if (!holders.has(sandbox)) holders.set(sandbox, numbered.name);
			numbers.set(numbered.key, holders);
		}
	}
	const shared = [...files].filter(([, holders]) => holders.length > 1).sort(([a], [b]) => a.localeCompare(b));
	const collisions = [...numbers].filter(([, holders]) => holders.size > 1).sort(([a], [b]) => a.localeCompare(b));
	if (!shared.length && !collisions.length) return `no file or numbered name is shared by two running tasks of ${repo}`;
	const lines: string[] = [];
	if (collisions.length)
		lines.push("numbered names", ...table(collisions.map(([key, holders]) => [key, [...holders].map(([sandbox, name]) => `${sandbox} ${name}`).join(", ")])));
	if (shared.length) lines.push(...(lines.length ? [""] : []), "files", ...table(shared.map(([path, holders]) => [path, holders.join(", ")])));
	return lines.join("\n");
}
