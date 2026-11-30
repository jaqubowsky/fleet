import { FLEET } from "./home.ts";
import type { Io } from "./io.ts";

export const EVENTS_LOG = `${FLEET.tasks}/fleet-events.log`;

export function logEvent(io: Io, kind: "up" | "steer" | "down" | "stop" | "start" | "created", agent: string, text?: string): void {
	const fields = [io.now().toISOString(), io.terminal, kind, agent, `session=${encodeURIComponent(io.sessionId ?? "")}`];
	if (kind === "created") fields.push("runtime=1");
	if (text !== undefined) fields.push(JSON.stringify(text));
	io.append(`${io.home}/${EVENTS_LOG}`, fields.join(" "));
}

export type Runtime = {
	coverage: "complete" | "partial" | "unavailable";
	started_at?: string;
	finished_at: string;
	elapsed_ms?: number;
	running_ms?: number;
	stopped_ms?: number;
	stop_count?: number;
	restart_count?: number;
	running_periods?: { started_at: string; finished_at: string }[];
};

export function runtimeOf(log: string | undefined, agent: string, finished: Date): Runtime {
	const events = (log ?? "").split("\n").map((line) => {
		const [at, , kind, name, ...fields] = line.split(" ");
		return { at, kind, name, fields, time: Date.parse(at) };
	}).filter((event) => event.name === agent && event.time <= finished.getTime());
	const creation = events.map((event) => event.kind).lastIndexOf("created");
	const begin = creation >= 0 ? creation : events.map((event) => event.kind).lastIndexOf("up");
	if (begin < 0) return { coverage: "unavailable", finished_at: finished.toISOString() };
	const first = events[begin];
	let complete = first.kind === "created" && first.fields.includes("runtime=1");
	let stoppedAt: number | undefined;
	let stoppedMs = 0;
	let stops = 0;
	let restarts = 0;
	let last = first.time;
	let runningSince = first.time;
	const periods: { started_at: string; finished_at: string }[] = [];
	for (const event of events.slice(begin + 1)) {
		if (event.time < last || event.kind === "down") complete = false;
		last = event.time;
		if (event.kind === "stop" && stoppedAt === undefined) {
			periods.push({ started_at: new Date(runningSince).toISOString(), finished_at: new Date(event.time).toISOString() });
			stoppedAt = event.time;
			stops++;
		}
		if (event.kind === "start") {
			if (stoppedAt === undefined) complete = false;
			else {
				stoppedMs += event.time - stoppedAt;
				stoppedAt = undefined;
				runningSince = event.time;
				restarts++;
			}
		}
	}
	if (stoppedAt !== undefined) stoppedMs += finished.getTime() - stoppedAt;
	else periods.push({ started_at: new Date(runningSince).toISOString(), finished_at: finished.toISOString() });
	const elapsed = finished.getTime() - first.time;
	const runtime: Runtime = {
		coverage: complete ? "complete" : "partial",
		started_at: first.at,
		finished_at: finished.toISOString(),
		elapsed_ms: elapsed,
	};
	if (complete) Object.assign(runtime, { running_ms: elapsed - stoppedMs, stopped_ms: stoppedMs, stop_count: stops, restart_count: restarts, running_periods: periods });
	return runtime;
}

export function eventAgents(log: string, sessionId: string | undefined): string[] {
	if (!sessionId) return [];
	const seen = new Set<string>();
	for (const line of log.split("\n")) {
		const [, , kind, agent, session] = line.split(" ");
		if (!agent || (kind !== "up" && kind !== "steer" && kind !== "start" && kind !== "down")) continue;
		if (kind === "down") seen.delete(agent);
		else if (session === `session=${encodeURIComponent(sessionId)}`) seen.add(agent);
	}
	return [...seen];
}

export function leftInTerminal(log: string, terminal: string, sessionId: string | undefined): string[] {
	if (!sessionId || terminal === "-") return [];
	const touched = new Map<string, { terminal: string; session: string }>();
	for (const line of log.split("\n")) {
		const [, from, kind, agent, session] = line.split(" ");
		if (!agent) continue;
		if (kind === "down") touched.delete(agent);
		if (kind === "up" || kind === "steer" || kind === "start") touched.set(agent, { terminal: from, session });
	}
	const own = `session=${encodeURIComponent(sessionId)}`;
	return [...touched].filter(([, last]) => last.terminal === terminal && last.session !== own).map(([agent]) => agent);
}

export function lifecycle(log: string): { closed: Map<string, string>; steered: Map<string, string> } {
	const closed = new Map<string, string>();
	const steered = new Map<string, string>();
	for (const line of log.split("\n")) {
		const [at, , kind, agent, session = ""] = line.split(" ");
		if (!agent) continue;
		if (kind === "down") closed.set(agent, decodeURIComponent(session.replace(/^session=/, "")));
		if (kind === "up") closed.delete(agent);
		if (kind === "steer") steered.set(agent, at);
	}
	return { closed, steered };
}
