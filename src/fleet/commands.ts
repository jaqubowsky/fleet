import { release } from "./account.ts";
import { dirname } from "node:path";
import { CLI, KINDS, type AgentName } from "../harness.ts";
import { type Io, seatOf } from "./io.ts";
import { ACTIVITY } from "../../extensions/activity.ts";
import { activityOf, projection, toolUsage } from "./activity.ts";
import { render } from "../render/render.ts";
import {
	artifactsDir,
	taskDir,
	repositoryCheckout,
	groupManifest,
	repositoryManifest,
} from "./repositories.ts";
import { INSTALL_LOG } from "./deps.ts";
import { checkoutLinearServer, linearLogins } from "./linear-login.ts";
import { isAncestor, landedRef, onRemote } from "./land.ts";
import { EVENTS_LOG, logEvent, runtimeOf } from "./events.ts";
import { agentCache, FLEET, FLEET_HOME } from "./home.ts";
import { fleetTerminals, statusOf, terminalOf } from "./terminals.ts";
import { harnessStamp, imageStampPath, resumeAgent, staleOnce, staleSandbox, uncommittedImageSources } from "./up.ts";
import {
	checkoutProbe,
	commitsOf,
	formatRows,
	parseCheckout,
	sandboxes,
	type Row,
	type Sandbox,
} from "./status.ts";
import { mergeSessions, oneLine, parseEntries, summarize, type Summary } from "./usage.ts";

export function resolveSandbox(name: string, io: Io): Sandbox {
	const all = sandboxes(io);
	const hit = all.find((s) => s.name === name);
	if (hit) return hit;

	throw new Error(
		`no fleet container named ${name}; running: ${all.map((s) => s.name).join(", ") || "none"}`,
	);
}

export function activityNow(task: string, io: Io): string {
	return projection(
		activityOf(io.read(`${task}/${ACTIVITY}`)),
		sessionUsage(task, io)?.totals.cost,
		io.now(),
	);
}

export function ls(io: Io, root?: string): string {
	const live = fleetTerminals(io);
	const listed = sandboxes(io);
	const rows: Row[] = listed.map((s) => {
		const stopped = s.status === "stopped";
		const agent = stopped ? "stopped" : statusOf(terminalOf(s.name, live));
		const manifest = groupManifest(s.name, io);
		const canProbe = !stopped && s.status === "running";
		let checkout = { branch: "?", dirty: 0, head: "" };
		try {
			if (canProbe)
				checkout = parseCheckout(
					io.sbx(["exec", s.name, "sh", "-c", checkoutProbe], { quiet: true }),
				);
		} catch (error) {
			return {
				sandbox: s.name,
				status: "failed",
				agent,
				branch: "?",
				dirty: 0,
				facts: lastLine(error),
			};
		}
		const repo = s.workspaces[0];
		const task = repo ? taskDir(repo, s.name, io) : undefined;
		const commits =
			canProbe && repo && !manifest ? commitsOf(io, s.name) : undefined;
		const checkouts: string[] = [];
		for (const entry of manifest?.repositories ?? []) {
			try {
				const current = canProbe
					? repositoryCheckout(io, s.name, entry.workspace)
					: undefined;
				checkouts.push(
					`${entry.name} ${current?.branch ?? entry.branch} ${current?.dirty ?? "?"} dirty ${current?.head ?? entry.baseSha}${canProbe ? "" : " (last known)"}`,
				);
				if (canProbe) checkouts.push(`commits ${commitsOf(io, s.name, entry)}`);
			} catch (error) {
				return {
					sandbox: s.name,
					status: "failed",
					agent,
					branch: checkout.branch,
					dirty: checkout.dirty,
					facts: `${entry.name}: ${lastLine(error)}`,
				};
			}
		}
		return {
			sandbox: s.name,
			status: stopped ? "stopped" : s.status,
			agent,
			branch: checkout.branch,
			dirty: checkout.dirty,
			activity: task ? activityNow(task, io) : undefined,
			facts:
				[commits && `commits ${commits}`, ...checkouts]
					.filter(Boolean)
					.join("\n  ") || undefined,
		};
	});
	const logins = root
		? linearLogins(listed.map((s) => s.workspaces[0] && checkoutLinearServer(root, s.workspaces[0], io)), io)
		: [];
	return [formatRows(rows), ...logins].join("\n");
}

function lastLine(error: unknown): string {
	return (
		(error instanceof Error ? error.message : String(error))
			.trim()
			.split("\n")
			.at(-1) ?? ""
	);
}

export function peek(sandbox: string, io: Io, lines = 40): string {
	const entry = sandboxes(io).find((s) => s.name === sandbox);
	if (entry?.status === "stopped") return `${sandbox}: stopped; checkout not probed`;
	const manifest = groupManifest(sandbox, io);
	const git = manifest
		? manifest.repositories
				.map((entry, index) => {
					const log =
						index === 0
							? INSTALL_LOG
							: `${INSTALL_LOG.slice(0, -4)}-${entry.workspace.split("/").at(-1)}.log`;
					const checkout = repositoryCheckout(io, sandbox, entry.workspace);
					const state = io.sbx(
						[
							"exec",
							sandbox,
							"sh",
							"-c",
							'cd "$1" && git status --short && echo --- && git log --oneline -8 && echo --- && git diff --stat HEAD && echo --- && (tail -3 "$2" 2>/dev/null || echo "deps: no install log")',
							"--",
							entry.workspace,
							log,
						],
						{ quiet: true },
					);
					return `${entry.name} ${checkout.branch} ${checkout.dirty} dirty ${checkout.head} (${entry.workspace})\n${state}`;
				})
				.join("\n")
		: io.sbx(
				[
					"exec",
					sandbox,
					"sh",
					"-c",
					`cd "$WORKSPACE_DIR" && git status --short && echo --- && git log --oneline -8 && echo --- && git diff --stat HEAD && echo --- && (tail -3 ${INSTALL_LOG} 2>/dev/null || echo "deps: no install log")`,
				],
				{ quiet: true },
			);
	const terminal = terminalOf(sandbox, fleetTerminals(io));
	const tail = terminal
		? io.hcText(["read", terminal.address, "--lines", String(lines)])
		: `(no terminal for ${sandbox}; the tab may still be coming up, or ${CLI} start ${sandbox} reopens it)`;
	return `${git}\n=== last ${lines} lines\n${tail}`;
}

export function stop(sandbox: Sandbox, io: Io): void {
	if (sandbox.status === "stopped") throw new Error(`${sandbox.name}: already stopped`);
	const terminal = terminalOf(sandbox.name, fleetTerminals(io));
	io.sbx(["stop", sandbox.name], { quiet: true });
	logEvent(io, "stop", sandbox.name);
	if (terminal) io.hc(["kill", terminal.address]);
	io.log(`${sandbox.name}: stopped; files kept. Resume with ${CLI} start ${sandbox.name}`);
}

export async function start(sandbox: Sandbox, root: string, io: Io): Promise<void> {
	const terminal = terminalOf(sandbox.name, fleetTerminals(io));
	if (terminal) throw new Error(`${sandbox.name}: already runs in terminal ${terminal.address}; inspect its tab before starting again`);
	const stale = staleSandbox(sandbox, root, io);
	if (stale) io.log(stale);
	await resumeAgent(sandbox, taskDir(sandbox.workspaces[0], sandbox.name, io), io);
	logEvent(io, "start", sandbox.name);
	io.log(`${sandbox.name}: started in a new tab, resuming its last session; no prompt sent`);
	const repo = sandbox.workspaces[0];
	for (const line of linearLogins([repo && checkoutLinearServer(root, repo, io)], io)) io.log(`${sandbox.name}: ${line}`);
}

export function steer(
	sandbox: Sandbox,
	text: string,
	io: Io,
	root?: string,
): void {
	seatOf(io);
	promptAgent(sandbox, text, io, { root });
}

const HOST_FLEET = new RegExp(String.raw`(?<![\w./~-])~/${FLEET_HOME.replace(".", "\\.")}/`, "g");

export function promptAgent(
	row: Sandbox,
	text: string,
	io: Io,
	{ root }: { root?: string } = {},
): void {
	if (row.status === "stopped") throw new Error(`${row.name}: stopped; run ${CLI} start ${row.name} first`);
	const sandbox = row.name;
	const terminal = terminalOf(sandbox, fleetTerminals(io));
	if (!terminal) throw new Error(`${sandbox}: no terminal runs its agent; run ${CLI} start ${sandbox} first`);
	const stale = root ? staleOnce(row, root, io) : undefined;
	if (stale) io.log(stale);
	const sent = text.replace(HOST_FLEET, `${io.home}/${FLEET_HOME}/`);
	logEvent(io, "steer", sandbox, sent);
	io.hc(["send", terminal.address, sent]);
	io.log(`${sandbox}: steered`);
}

const SHELL_SYNTAX = /[\s;&|<>$`(){}[\]*?~]/;

export function execScript(command: string[]): string {
	return command.length === 1 && SHELL_SYNTAX.test(command[0])
		? command[0]
		: 'exec "$@"';
}

export function exec(sandbox: string, command: string[], io: Io): void {
	const toolchain =
		"{ [ -r /etc/fnm-bash-env.sh ] && . /etc/fnm-bash-env.sh; } >/dev/null 2>&1 || true";
	io.sbx(
		[
			"exec",
			sandbox,
			"sh",
			"-c",
			`cd "$WORKSPACE_DIR" && ${toolchain}; ${execScript(command)}`,
			"--",
			...command,
		],
		{ stream: true },
	);
}

export function renderHost(root: string, io: Io): void {
	const { name } = seatOf(io);
	render(
		{ root, agent: name, seat: "host", out: `${io.home}/${KINDS[name].home}` },
		io,
	);
}

export function build(
	root: string,
	name: AgentName | undefined,
	io: Io,
	{ tag, source = root }: { tag?: string; source?: string } = {},
): void {
	if (source !== root && !tag)
		throw new Error(`a build from ${source} needs --tag, so ${CLI} build without one keeps v1 on this checkout`);
	const kind = KINDS[name ?? seatOf(io).name];
	const uncommitted = source === root ? [] : uncommittedImageSources(source, kind, io);
	if (uncommitted.length)
		throw new Error(
			`${source} has uncommitted changes in ${uncommitted.join(", ")}; a variant is one commit (ADR 017), so commit them before ${CLI} build --tag`,
		);
	const image = tag ? `${kind.image.split(":")[0]}:${tag}` : kind.image;
	const stage = `${io.tmp}/${kind.name}-sbx-stage-${io.now().getTime()}`;
	render({ root: source, agent: kind.name, seat: "container", out: stage }, io);
	const stamp = harnessStamp(source, kind, io);
	io.run(`${root}/sbx/build.sh`, [kind.name, image, stage, `${io.tmp}/${image.replace(/[:/]/g, "-")}.tar`]);
	io.mkdir(`${io.home}/${agentCache(kind.name)}`);
	io.write(imageStampPath(kind, io, image), `${stamp}\n`);
}

export function copy(from: string, to: string, io: Io): void {
	io.sbx(["cp", from, to]);
}

type Artifact = { path: string; size: number; mtime: Date };

export function collect(
	root: string,
	rel: string,
	io: Io,
	found: Artifact[],
): Artifact[] {
	for (const name of io.list(rel ? `${root}/${rel}` : root)) {
		const path = rel ? `${rel}/${name}` : name;
		const info = io.stat(`${root}/${path}`);
		if (!info) continue;
		if (info.dir) collect(root, path, io, found);
		else found.push({ path, size: info.size, mtime: info.mtime });
	}

	return found;
}

function bytes(size: number): string {
	if (size < 1024) return `${size}B`;
	if (size < 1048576) return `${Math.round(size / 1024)}K`;
	return `${(size / 1048576).toFixed(1)}M`;
}

function age(mtime: Date, io: Io): string {
	const minutes = Math.round((io.now().getTime() - mtime.getTime()) / 60000);
	if (minutes < 60) return `${minutes}m ago`;
	if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
	return `${Math.round(minutes / 1440)}d ago`;
}

type Line = { indent: string; name: string; detail: string };

function entries(dir: string, io: Io): { files: Artifact[]; dirs: string[] } {
	const files: Artifact[] = [];
	const dirs: string[] = [];
	for (const name of io.list(dir)) {
		const info = io.stat(`${dir}/${name}`);
		if (!info) continue;
		if (info.dir) dirs.push(name);
		else files.push({ path: name, size: info.size, mtime: info.mtime });
	}
	files.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
	dirs.sort();
	return { files, dirs };
}

function fileLine(indent: string, f: Artifact, io: Io): Line {
	return {
		indent,
		name: f.path,
		detail: `${bytes(f.size).padStart(6)}  ${age(f.mtime, io)}`,
	};
}

function folderLine(indent: string, dir: string, name: string, io: Io): Line {
	const inside = collect(`${dir}/${name}`, "", io, []);
	return {
		indent,
		name: `${name}/`,
		detail: `${inside.length} files  ${bytes(inside.reduce((sum, f) => sum + f.size, 0))}`,
	};
}

function isTask(dir: string, io: Io): boolean {
	return io.stat(`${dir}/logs`)?.dir === true;
}

export function artifacts(repo: string, io: Io): string {
	const roots = new Set([artifactsDir(repo, io)]);
	for (const file of io.list(`${io.home}/${FLEET.config}/fleet`)) {
		if (!file.endsWith(".json")) continue;
		const sandbox = file.slice(0, -5);
		let manifest;
		try {
			manifest = repositoryManifest(sandbox, io);
		} catch (error) {
			io.log(`fleet artifacts: skipped ${(error as Error).message}`);
			continue;
		}
		if (manifest?.repositories.some((entry) => entry.repo === repo))
			roots.add(dirname(taskDir(repo, sandbox, io)));
	}
	return [...roots].map((root) => artifactListing(root, io)).join("\n\n");
}

function artifactListing(root: string, io: Io): string {
	const top = entries(root, io);
	const tasks = top.dirs.filter((d) => isTask(`${root}/${d}`, io));
	const lines: Line[] = [];
	for (const task of tasks) {
		lines.push({
			indent: "",
			name: root.startsWith(`${io.home}/${FLEET.tasks}/groups/`)
				? `${root}/${task}/`
				: `${task}/`,
			detail: "",
		});
		const inside = entries(`${root}/${task}`, io);
		lines.push(
			...inside.files.map((f) => fileLine("  ", f, io)),
			...inside.dirs.map((d) => folderLine("  ", `${root}/${task}`, d, io)),
		);
	}
	lines.push(
		...top.dirs
			.filter((d) => !tasks.includes(d))
			.map((d) => folderLine("", root, d, io)),
		...top.files.map((f) => fileLine("", f, io)),
	);
	if (!lines.length) return `${root}\nnothing left here yet`;

	const width = Math.max(...lines.map((l) => l.name.length));

	return [
		root,
		...lines.map((l) =>
			l.detail
				? `${l.indent}${l.name.padEnd(width)}  ${l.detail}`
				: `${l.indent}${l.name}`,
		),
	].join("\n");
}

export function sessionUsage(
	task: string,
	io: Io,
	branch?: string,
	repo?: string,
	from?: string,
	until?: string,
): Summary | undefined {
	const files = collect(`${task}/logs/sessions`, "", io, []).filter(
		(f) => f.path.endsWith(".jsonl") && !f.path.includes("subagent-artifacts/"),
	);
	if (!files.length) return undefined;
	const seen = new Set<string>();
	const entries = mergeSessions(
		files.map((f) => parseEntries(io.read(`${task}/logs/sessions/${f.path}`) ?? "", seen)),
	).filter((entry) =>
			(!from || !!entry.timestamp && Date.parse(entry.timestamp) >= Date.parse(from)) &&
			(!until || !!entry.timestamp && Date.parse(entry.timestamp) <= Date.parse(until)));
	const first = entries.find(
		(e) => e.type === "message" && e.message?.role === "assistant",
	)?.timestamp;
	const commits =
		repo && first && branch && hasBranch(branch, repo, io)
			? io
					.git(["log", "--format=%h\t%cI", `--since=${first}`, branch], repo)
					.split("\n")
					.filter(Boolean)
					.map((line) => {
						const [sha, at] = line.split("\t");
						return { sha, at };
					})
			: [];
	return summarize(entries, commits);
}

function hasBranch(branch: string, repo: string, io: Io): boolean {
	try {
		io.git(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], repo);
		return true;
	} catch {
		return false;
	}
}

function landed(
	sandbox: string,
	head: string,
	repo: string | undefined,
	io: Io,
): boolean {
	if (!head || !repo) return true;
	try {
		io.git(["cat-file", "-e", `${head}^{commit}`], repo);
		return true;
	} catch {
		return onRemote(sandbox, repo, head, io);
	}
}


const GUEST_CGROUP = "/sys/fs/cgroup/docker";
const GUEST_MEMORY_FILES = ["memory.peak", "memory.stat", "memory.events"].map(
	(f) => `${GUEST_CGROUP}/${f}`,
);

function recordMemory(sandbox: string, task: string, io: Io): void {
	let printed: string;
	try {
		printed = io
			.sbx(["exec", sandbox, "cat", ...GUEST_MEMORY_FILES], { quiet: true })
			.trim();
	} catch (error) {
		io.log(
			`${sandbox}: no memory recorded: ${(error as Error).message.split("\n").slice(1).join(" ")}`,
		);
		return;
	}
	const [peak, ...counters] = printed.split("\n");
	const counter = new Map(
		counters.map((line) => line.split(" ") as [string, string]),
	);
	const memory = {
		peakBytes: peak ? Number(peak) : Number.NaN,
		anonBytes: Number(counter.get("anon")),
		high: Number(counter.get("high")),
		oom: Number(counter.get("oom")),
	};
	const unreadable = Object.entries(memory)
		.filter(([, value]) => !Number.isInteger(value))
		.map(([key]) => key);
	if (unreadable.length) {
		io.log(
			`${sandbox}: no memory recorded: ${unreadable.join(", ")} unreadable in ${GUEST_CGROUP}`,
		);
		return;
	}
	io.write(`${task}/logs/memory.json`, `${JSON.stringify(memory)}\n`);
	io.log(
		`${sandbox}: memory peak ${(memory.peakBytes / 2 ** 30).toFixed(1)} GiB -> ${task}/logs/memory.json`,
	);
}

export function down(sandbox: string, opts: { force?: boolean }, io: Io): void {
	const entry = sandboxes(io).find((s) => s.name === sandbox);
	if (!entry) throw new Error(`no fleet container named ${sandbox}`);
	const checkout = parseCheckout(
		io.sbx(["exec", sandbox, "sh", "-c", checkoutProbe], { quiet: true }),
	);
	const manifest = repositoryManifest(sandbox, io);
	if (manifest && !opts.force) {
		for (const repo of manifest.repositories) {
			const current = repositoryCheckout(io, sandbox, repo.workspace);
			if (current.dirty)
				throw new Error(
					`${repo.name}: ${current.dirty} uncommitted file(s); commit them before closing ${sandbox}`,
				);
			if (
				current.head !== repo.baseSha &&
				!isAncestor(repo.repo, current.head, landedRef(sandbox, repo), io) &&
				!onRemote(sandbox, repo.workspace, current.head, io)
			)
				throw new Error(
					`${repo.name}: ${current.head} is not landed on ${repo.branch}; run ${CLI} land first`,
				);
		}
	}
	if (!manifest && checkout.dirty && !opts.force) {
		throw new Error(
			`${sandbox} has ${checkout.dirty} uncommitted file(s) on ${checkout.branch}; commit them in the container or pass --force to discard`,
		);
	}
	if (
		!manifest &&
		!landed(sandbox, checkout.head, entry.workspaces[0], io) &&
		!opts.force
	) {
		throw new Error(
			`${sandbox} has commits on ${checkout.branch} that never reached ${entry.workspaces[0]}; run ${CLI} land first or pass --force to discard`,
		);
	}
	const runtime = runtimeOf(io.read(`${io.home}/${EVENTS_LOG}`), sandbox, io.now());
	logEvent(io, "down", sandbox);
	const repo = entry.workspaces[0];
	const task = taskDir(repo ?? "", sandbox, io);
	const from = runtime.coverage === "complete" ? runtime.started_at : undefined;
	const summary = sessionUsage(task, io, checkout.branch, repo, from, from ? runtime.finished_at : undefined);
	if (summary) {
		summary.usage_scope = from ? "container_lifetime" : "task_sessions";
		summary.runtime = runtime;
		const tools = toolUsage(io.read(`${task}/${ACTIVITY}`), runtime);
		if (tools) summary.tools = tools;
		summary.task = { branch: checkout.branch, head: checkout.head };
		io.write(`${task}/logs/usage.json`, `${JSON.stringify(summary, null, 2)}\n`);
		io.log(`${sandbox}: usage ${oneLine(summary)} -> ${task}/logs/usage.json`);
		const minutes = (ms: number) => `${Math.round(ms / 60_000)}m`;
		io.log(`${sandbox}: working ${minutes(summary.time.working_ms)}, waiting for a steer ${minutes(summary.time.waiting_for_steer_ms)}, waiting for a background job ${minutes(summary.time.waiting_for_job_ms)}, away ${minutes(summary.time.away_ms)}`);
		io.log(runtime.coverage === "complete"
			? `${sandbox}: elapsed ${Math.round(runtime.elapsed_ms! / 60000)}m, running ${Math.round(runtime.running_ms! / 60000)}m, stopped ${Math.round(runtime.stopped_ms! / 60000)}m`
			: `${sandbox}: runtime coverage ${runtime.coverage}; running and stopped time not recorded`);
		if (tools?.activity_gaps?.length)
			io.log(`${sandbox}: ${tools.activity_gaps.length} long tool-activity gap(s); not classified as stalls`);
	} else {
		io.log(
			`${sandbox}: no session in ${task}/logs/sessions (the container's agent never ran)`,
		);
	}
	if (io.stat(task)?.dir) recordMemory(sandbox, task, io);
	if (repo && io.list(dirname(task)).length)
		io.log(
			`${sandbox}: artifacts stay in ${task}, read them with ${CLI} artifacts --repo ${repo}`,
		);
	const terminal = terminalOf(sandbox, fleetTerminals(io));
	if (terminal) io.hc(["kill", terminal.address]);
	try {
		io.sbx(["rm", "-f", sandbox], { quiet: true });
	} catch (error) {
		if (sandboxes(io).some((s) => s.name === sandbox)) throw error;
		io.log(
			`${sandbox}: removed, but sbx reported: ${(error as Error).message.split("\n").slice(1).join(" ")}`,
		);
		release(sandbox, io);
		return;
	}
	release(sandbox, io);
	io.log(`${sandbox}: removed`);
}
