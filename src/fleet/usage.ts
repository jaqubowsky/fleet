import type { ToolUsage } from "./activity.ts";
import type { Runtime } from "./events.ts";

type Cost = { total?: number };
type Usage = { input?: number; output?: number; cacheRead?: number; cacheWrite?: number; reasoning?: number; cost?: Cost };
type ToolCall = { type: string; name?: string; arguments?: { path?: string } };
type Entry = {
	type: string;
	timestamp?: string;
	session?: number;
	repeat?: boolean;
	sidechain?: boolean;
	modelId?: string;
	kind?: string;
	usage?: Usage;
	message?: { role: string; model?: string; stopReason?: string; usage?: Usage; content?: ToolCall[] | string };
};

type Wait = "waiting_for_steer_ms" | "waiting_for_job_ms";

export type Time = Record<Wait | "working_ms" | "away_ms", number>;

const AWAY_MS = 4 * 3_600_000;

type Commit = { sha: string; at: string };

export type Run = {
	skill: string;
	model: string;
	started_at: string;
	finished_at: string;
	requests: number;
	input: number;
	cached_input: number;
	cache_write: number;
	output: number;
	reasoning: number;
	cost: number;
	compactions: number;
	commits: string[];
};

export type Summary = {
	usage_scope?: "container_lifetime" | "task_sessions";
	runtime?: Runtime;
	tools?: ToolUsage;
	task?: { branch: string; head: string };
	runs: Run[];
	totals: Pick<Run, "requests" | "input" | "cached_input" | "cache_write" | "output" | "reasoning" | "cost" | "compactions">;
	cache_hit_ratio: number;
	cache_misses: number;
	cache_warm_cost: number;
	model_changes: number;
	time: Time;
};

const SKILL_FILE = /\/skills\/([^/]+)\/SKILL\.md$/;
const DIRECT = "direct";

type ClaudeUsage = {
	input_tokens?: number;
	output_tokens?: number;
	cache_read_input_tokens?: number;
	cache_creation_input_tokens?: number;
	cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
	iterations?: (ClaudeUsage & { type?: string; model?: string })[];
};

type Card = { input: number; output: number; cacheRead: number };

const CLAUDE_USD_PER_MTOK: Record<string, Card & { above?: Card & { tokens: number } }> = {
	"claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2 },
	"claude-fable-5-1": { input: 10, output: 50, cacheRead: 0.25 },
	"claude-fable-5": { input: 10, output: 50, cacheRead: 1 },
	"claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
	"claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
	"claude-opus-5": { input: 5, output: 25, cacheRead: 0.5 },
	"claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1 },
	"claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.2 },
	"claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2 },
	"claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, above: { tokens: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05 } },
	"claude-haiku-4-5": { input: 1, output: 5, cacheRead: 0.1 },
};

function claudeCost(model: string | undefined, usage: ClaudeUsage): number {
	const card = CLAUDE_USD_PER_MTOK[(model ?? "").replace(/\[.*\]$/, "")];
	if (!card) return 0;
	const written = usage.cache_creation_input_tokens ?? 0;
	const prompt = (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + written;
	const price = card.above && prompt > card.above.tokens ? card.above : card;
	const hour = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
	const tokens =
		(usage.input_tokens ?? 0) * price.input +
		(usage.output_tokens ?? 0) * price.output +
		(usage.cache_read_input_tokens ?? 0) * price.cacheRead +
		(written - hour) * price.input * 1.25 +
		hour * price.input * 2;
	const advice = (usage.iterations ?? [])
		.filter((iteration) => iteration.type === "advisor_message")
		.reduce((sum, iteration) => sum + claudeCost(iteration.model, iteration), 0);
	return tokens / 1_000_000 + advice;
}
type ClaudePart = { type: string; name?: string; input?: { file_path?: string; skill?: string } };
type ClaudeLine = { type: string; subtype?: string; timestamp?: string; origin?: { kind?: string }; attachment?: { humanTurn?: boolean }; isSidechain?: boolean; message?: { id?: string; role?: string; model?: string; usage?: ClaudeUsage; content?: ClaudePart[] | string } };

function claudeCalls(content: ClaudePart[] | string | undefined): ToolCall[] {
	if (!Array.isArray(content)) return [];
	return content.flatMap((part): ToolCall[] => {
		if (part.type !== "tool_use") return [];
		if (part.name === "Skill" && part.input?.skill) return [{ type: "toolCall", name: "read", arguments: { path: `/skills/${part.input.skill}/SKILL.md` } }];
		if (part.name === "Read") return [{ type: "toolCall", name: "read", arguments: { path: part.input?.file_path } }];
		return [];
	});
}

function fromClaude(line: ClaudeLine, seen: Set<string>): Entry[] {
	if (line.type === "system" && line.subtype === "compact_boundary") return [{ type: "compaction", timestamp: line.timestamp }];
	if (line.type === "system" && line.subtype === "turn_duration") return [{ type: "turn_end", timestamp: line.timestamp }];
	if (line.type === "user" && line.origin?.kind === "task-notification") return [{ type: "job_done", timestamp: line.timestamp }];
	if (line.type === "user" || line.type === "attachment") {
		const typed = line.type === "user" ? line.origin?.kind === "human" : line.attachment?.humanTurn === true;
		return typed ? [{ type: "message", timestamp: line.timestamp, message: { role: "user" } }] : [];
	}
	const usage = line.message?.usage;
	if (line.type !== "assistant" || !usage) return [];
	const id = line.message?.id;
	const repeat = !!id && seen.has(id);
	if (id) seen.add(id);
	if (repeat) return [{ type: "message", timestamp: line.timestamp, repeat, message: { role: "assistant", model: line.message?.model, content: claudeCalls(line.message?.content) } }];
	return [
		{
			type: "message",
			timestamp: line.timestamp,
			sidechain: line.isSidechain,
			message: {
				role: "assistant",
				model: line.message?.model,
				usage: { input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens, cost: { total: claudeCost(line.message?.model, usage) } },
				content: claudeCalls(line.message?.content),
			},
		},
	];
}

export function parseEntries(jsonl: string, seen = new Set<string>()): Entry[] {
	return jsonl
		.split("\n")
		.filter((line) => line.trim())
		.flatMap((line) => {
			let parsed: Entry & ClaudeLine;
			try {
				parsed = JSON.parse(line);
			} catch {
				return [];
			}
			return ["assistant", "system", "user", "attachment"].includes(parsed.type) ? fromClaude(parsed, seen) : [parsed as Entry];
		});
}

function skillRead(content: ToolCall[] | string | undefined): string | undefined {
	if (!Array.isArray(content)) return undefined;
	for (const part of content) {
		if (part.type !== "toolCall" || part.name !== "read") continue;
		const hit = SKILL_FILE.exec(part.arguments?.path ?? "");
		if (hit) return hit[1];
	}
	return undefined;
}

function emptyRun(skill: string, model: string, at: string): Run {
	return { skill, model, started_at: at, finished_at: at, requests: 0, input: 0, cached_input: 0, cache_write: 0, output: 0, reasoning: 0, cost: 0, compactions: 0, commits: [] };
}

export function summarize(entries: Entry[], commits: Commit[] = []): Summary {
	const runs: Run[] = [];
	const sidechainRuns = new Set<Run>();
	const sessions = new Map<number | undefined, { skill: string; model: string; run?: Run }>();
	let modelChanges = -1;
	let warm = 0;
	let misses = 0;

	for (const entry of entries) {
		const lane = sessions.get(entry.session) ?? { skill: DIRECT, model: "" };
		sessions.set(entry.session, lane);
		if (entry.type === "model_change") {
			lane.model = entry.modelId ?? lane.model;
			modelChanges++;
			continue;
		}
		if (entry.type === "usage" && entry.kind === "cache_warm") {
			warm += entry.usage?.cost?.total ?? 0;
			continue;
		}
		if (entry.type === "compaction") {
			const run = lane.run ?? runs.at(-1);
			if (run) run.compactions++;
			continue;
		}
		if (entry.type === "message" && entry.message?.role === "user") {
			lane.skill = DIRECT;
			continue;
		}
		if (entry.type !== "message" || entry.message?.role !== "assistant") continue;
		lane.skill = skillRead(entry.message.content) ?? lane.skill;
		lane.model = entry.message.model ?? lane.model;
		if (entry.repeat) continue;
		const usage = entry.message.usage ?? {};
		const at = entry.timestamp ?? "";
		if (!lane.run || lane.run.skill !== lane.skill || lane.run.model !== lane.model) {
			lane.run = emptyRun(lane.skill, lane.model, at);
			runs.push(lane.run);
			if (entry.sidechain) sidechainRuns.add(lane.run);
		}
		const run = lane.run;
		run.finished_at = at;
		run.requests++;
		run.input += usage.input ?? 0;
		run.cached_input += usage.cacheRead ?? 0;
		run.cache_write += usage.cacheWrite ?? 0;
		run.output += usage.output ?? 0;
		run.reasoning += usage.reasoning ?? 0;
		run.cost += usage.cost?.total ?? 0;
		if (!(usage.cacheRead ?? 0)) misses++;
	}

	const mainRuns = runs.filter((r) => !sidechainRuns.has(r));
	const owners = mainRuns.length ? mainRuns : runs;
	for (const commit of commits) {
		const run = owners.find((r) => r.started_at <= commit.at && commit.at <= r.finished_at) ?? owners.find((r) => commit.at < r.started_at);
		(run ?? owners.at(-1))?.commits.push(commit.sha);
	}

	const totals = runs.reduce(
		(sum, r) => ({
			requests: sum.requests + r.requests,
			input: sum.input + r.input,
			cached_input: sum.cached_input + r.cached_input,
			cache_write: sum.cache_write + r.cache_write,
			output: sum.output + r.output,
			reasoning: sum.reasoning + r.reasoning,
			cost: sum.cost + r.cost,
			compactions: sum.compactions + r.compactions,
		}),
		{ requests: 0, input: 0, cached_input: 0, cache_write: 0, output: 0, reasoning: 0, cost: 0, compactions: 0 },
	);
	const seen = totals.input + totals.cached_input;

	return { runs, totals, cache_hit_ratio: seen ? totals.cached_input / seen : 0, cache_misses: misses, cache_warm_cost: warm, model_changes: Math.max(modelChanges, 0), time: timeOf(entries) };
}

function wakes(entry: Entry): Wait | undefined {
	if (entry.type === "message" && entry.message?.role === "user") return "waiting_for_steer_ms";
	if (entry.type === "job_done" || entry.type === "custom_message") return "waiting_for_job_ms";
	return undefined;
}

function timeOf(entries: Entry[]): Time {
	const lanes = new Map<number | undefined, { first: number; last: number; ended?: number }>();
	const waits = new Map<string, { kind: Wait; ms: number }>();
	for (const entry of entries) {
		const at = Date.parse(entry.timestamp ?? "");
		const assistant = entry.type === "message" && entry.message?.role === "assistant";
		const wake = wakes(entry);
		if (!at || !(assistant || wake || entry.type === "turn_end")) continue;
		const lane = lanes.get(entry.session) ?? { first: at, last: at };
		lanes.set(entry.session, lane);
		lane.last = at;
		if (wake && lane.ended !== undefined) waits.set(`${lane.ended} ${at}`, { kind: wake, ms: at - lane.ended });
		if (wake || assistant) lane.ended = undefined;
		if (entry.type === "turn_end" || (assistant && (entry.message?.stopReason ?? "toolUse") !== "toolUse")) lane.ended = at;
	}

	const time: Time = { working_ms: 0, waiting_for_steer_ms: 0, waiting_for_job_ms: 0, away_ms: 0 };
	let reach = 0;
	for (const lane of [...lanes.values()].sort((a, b) => a.first - b.first)) {
		time.working_ms += Math.max(0, lane.last - Math.max(lane.first, reach));
		reach = Math.max(reach, lane.last);
	}
	for (const wait of waits.values()) {
		time[wait.ms >= AWAY_MS ? "away_ms" : wait.kind] += wait.ms;
		time.working_ms -= wait.ms;
	}
	return time;
}

export function oneLine(summary: Summary): string {
	const t = summary.totals;
	return `${t.requests} requests, ${summary.runs.length} run(s), cache hit ${Math.round(summary.cache_hit_ratio * 100)}% (${summary.cache_misses} miss), ${t.compactions} compaction(s), ${summary.model_changes} model change(s), cost ${t.cost.toFixed(2)}`;
}

export function mergeSessions(sessions: Entry[][]): Entry[] {
	return sessions
		.flatMap((entries, session) => {
			let at = 0;
			return entries.map((entry) => {
				at = Date.parse(entry.timestamp ?? "") || at;
				return { entry: { ...entry, session }, at };
			});
		})
		.sort((a, b) => a.at - b.at)
		.map(({ entry }) => entry);
}
