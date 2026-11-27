import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const ACTIVITY = "logs/activity.jsonl";
export const PULL_REQUEST = "logs/pull-request.json";

const PULL_REQUEST_URL = /https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/pull\/(\d+)/g;

export function record(taskDirectory: string, call: { tool: string; ok: boolean; agent?: string }, at = new Date()): void {
	mkdirSync(join(taskDirectory, "logs"), { recursive: true });
	appendFileSync(join(taskDirectory, ACTIVITY), `${JSON.stringify({ at: at.toISOString(), tool: call.tool, ok: call.ok, agent: call.agent ?? "main" })}\n`);
}

type PullRequest = { number: number; url: string };

function recorded(file: string): PullRequest[] {
	try {
		const read: unknown = JSON.parse(readFileSync(file, "utf8"));
		return Array.isArray(read) ? read : [];
	} catch {
		return [];
	}
}

export function branchPullRequest(cwd?: string): string {
	return spawnSync("gh", ["pr", "view", "--json", "url", "--jq", ".url"], { cwd, encoding: "utf8", timeout: 30_000 }).stdout ?? "";
}

function createdIn(command: string, cwd?: string): string | undefined {
	return command.match(/\bcd\s+(\S+)\s*&&\s*gh pr create/)?.[1] ?? cwd;
}

export function recordPullRequest(
	taskDirectory: string,
	command: string,
	output: string,
	view: (cwd?: string) => string = branchPullRequest,
	cwd?: string,
): void {
	if (!command.includes("gh pr create")) return;
	const file = join(taskDirectory, PULL_REQUEST);
	const known = recorded(file);
	const printed = output.match(PULL_REQUEST_URL) ? output : view(createdIn(command, cwd));
	const opened = [...printed.matchAll(PULL_REQUEST_URL)]
		.filter((match, i, all) => all.findIndex((other) => other[0] === match[0]) === i && !known.some((pullRequest) => pullRequest.url === match[0]))
		.map((match) => ({ number: Number(match[1]), url: match[0] }));
	if (!opened.length) return;
	mkdirSync(join(taskDirectory, "logs"), { recursive: true });
	writeFileSync(file, JSON.stringify([...known, ...opened]));
}

export default function (pi: any) {
	if (!process.env.FLEET_ARTIFACTS || !process.env.SANDBOX_NAME) return;
	const taskDirectory = join(process.env.FLEET_ARTIFACTS, process.env.SANDBOX_NAME);
	pi.on("tool_execution_end", (event: { toolName: string; isError: boolean }) => {
		record(taskDirectory, { tool: event.toolName, ok: !event.isError });
	});
	pi.on("tool_result", (event: { toolName: string; input: { command?: unknown }; content: { text?: string }[] }) => {
		if (event.toolName === "bash") recordPullRequest(taskDirectory, String(event.input.command ?? ""), event.content.map((part) => part.text ?? "").join("\n"));
	});
}
