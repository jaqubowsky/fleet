import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Seat } from "../harness.ts";

export type Io = {
	sbx(args: string[], opts?: { quiet?: boolean; stream?: boolean; timeoutMs?: number; input?: string }): string;
	hc<T = unknown>(args: string[]): T;
	hcText(args: string[]): string;
	app<T = unknown>(args: string[]): T;
	follow(command: string, args: string[], onLine: (line: string) => void, onClose: () => void): () => void;
	git(args: string[], cwd: string, opts?: { env?: Record<string, string>; input?: string; timeoutMs?: number }): string;
	gh(args: string[], cwd: string): string;
	read(path: string): string | undefined;
	write(path: string, text: string, mode?: number): void;
	rename(from: string, to: string): void;
	copy(from: string, to: string): void;
	remove(path: string): void;
	list(dir: string): string[];
	stat(path: string): { size: number; mtime: Date; dir: boolean } | undefined;
	append(path: string, line: string): void;
	mkdir(path: string): void;
	log(line: string): void;
	run(command: string, args: string[], cwd?: string): void;
	capture(command: string, args: string[], opts: { cwd: string; env: Record<string, string>; timeoutMs?: number }): string;
	sleep(ms: number): Promise<void>;
	now(): Date;
	home: string;
	seat?: Seat;
	tmp: string;
	terminal: string;
	sessionId?: string;
	env(name: string): string | undefined;
};

export class NoAnswer extends Error {
	constructor(command: string, timeoutMs: number) {
		super(`${command} gave no answer within ${timeoutMs / 1000}s`);
	}
}

function shell(cmd: string, args: string[], opts: { quiet?: boolean; stream?: boolean; cwd?: string; timeoutMs?: number; input?: string; env?: Record<string, string> } = {}): string {
	const result = spawnSync(cmd, args, {
		cwd: opts.cwd,
		env: opts.env && { ...process.env, ...opts.env },
		input: opts.input ?? "",
		encoding: "utf8",
		stdio: ["pipe", opts.stream ? "inherit" : "pipe", opts.quiet ? "pipe" : "inherit"],
		timeout: opts.timeoutMs,
		maxBuffer: 64 * 1024 * 1024,
	});
	const shown = args.map((a) => (a.length > 80 ? `${a.slice(0, 77)}...` : a)).join(" ");
	if ((result.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT") throw new NoAnswer(`${cmd} ${shown}`, opts.timeoutMs ?? 0);
	if (result.error) throw result.error;
	if (result.status !== 0) {
		const tail = [opts.quiet ? result.stderr : "", result.stdout].filter(Boolean).join("\n").trim().split("\n").slice(-20).join("\n");
		throw new Error(`${cmd} ${shown} failed (${result.status})${tail ? `\n${tail}` : ""}`);
	}
	return (result.stdout ?? "").trim();
}

function json<T>(cmd: string, args: string[]): T {
	const out = shell(cmd, args, { quiet: true });
	try {
		return (out ? JSON.parse(out) : {}) as T;
	} catch (cause) {
		throw new Error(`${cmd} returned invalid JSON`, { cause });
	}
}

export function realIo(home: string, seat?: Seat): Io {
	return {
		sbx: (args, opts) => shell("sbx", args, opts),
		hc: <T>(args: string[]) => json<T>("hc", [...args, "--json"]),
		hcText: (args) => shell("hc", args, { quiet: true }),
		app: <T>(args: string[]) => json<T>("herdr-app", args),
		follow: (command, args, onLine, onClose) => {
			const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
			let buf = "";
			child.stdout.on("data", (chunk: Buffer) => {
				buf += chunk.toString();
				for (let nl = buf.indexOf("\n"); nl >= 0; nl = buf.indexOf("\n")) {
					onLine(buf.slice(0, nl));
					buf = buf.slice(nl + 1);
				}
			});
			child.on("error", () => {});
			child.on("close", onClose);
			return () => child.kill();
		},
		git: (args, cwd, opts) => shell("git", args, { cwd, quiet: true, ...opts }),
		gh: (args, cwd) => shell("gh", args, { cwd, quiet: true, timeoutMs: 30_000 }),
		read: (path) => (existsSync(path) ? readFileSync(path, "utf8") : undefined),
		write: (path, text, mode) => {
			writeFileSync(path, text, { mode });
			if (mode !== undefined) chmodSync(path, mode);
		},
		rename: (from, to) => renameSync(from, to),
		copy: (from, to) => {
			copyFileSync(from, to);
			chmodSync(to, statSync(from).mode);
		},
		remove: (path) => rmSync(path, { recursive: true, force: true }),
		list: (dir) => {
			try {
				return readdirSync(dir);
			} catch {
				return [];
			}
		},
		stat: (path) => {
			try {
				const info = statSync(path);
				return { size: info.size, mtime: info.mtime, dir: info.isDirectory() };
			} catch {
				return undefined;
			}
		},
		append: (path, line) => {
			mkdirSync(dirname(path), { recursive: true });
			appendFileSync(path, `${line}\n`);
		},
		mkdir: (path) => mkdirSync(path, { recursive: true }),
		log: (line) => console.log(line),
		run: (command, args, cwd) => {
			const result = spawnSync(command, args, { cwd, stdio: "inherit" });
			if (result.error) throw result.error;
			if (result.status !== 0) throw new Error(`${command} failed (${result.status})`);
		},
		capture: (command, args, opts) => shell(command, args, { quiet: true, ...opts }),
		sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
		now: () => new Date(),
		home,
		seat,
		tmp: process.env.TMPDIR ?? "/tmp",
		terminal: process.env.HC_TERMINAL_ID ?? "-",
		sessionId: seat ? process.env[seat.sessionIdEnv] : undefined,
		env: (name) => process.env[name] || undefined,
	};
}

export function seatOf(io: Io): Seat {
	if (io.seat) return io.seat;
	const set = io.env("FLEET_SEAT");
	throw new Error(`FLEET_SEAT names the host session running fleet, pi or claude, and here it is ${set ? `${set}, neither` : "unset"}; the session's harness sets it`);
}
