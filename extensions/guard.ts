import { homedir } from "node:os";
import { downPermission, sandboxDownTarget } from "../src/guard/down.ts";
import { fetchQuestion } from "../src/guard/fetch.ts";
import { landPermission, sandboxLandStanding } from "../src/guard/land.ts";
import type { Kind } from "../src/harness.ts";
import { hostAt } from "../src/guard/host.ts";
import { OWN_CONFIG, OWN_CONFIG_UNREAD, ownConfig } from "../src/guard/own-config.ts";
import { decide, unknownTool } from "../src/guard/policy.ts";
import { TRUSTED, translate } from "../src/guard/translate.ts";
import { trackerEditQuestion } from "../src/guard/tracker.ts";

type ToolCallEvent = { toolName: string; input?: Record<string, unknown> };
type GuardContext = {
	cwd: string;
	hasUI?: boolean;
	ui?: { confirm(title: string, message: string): Promise<boolean> };
};
type GuardApi = {
	on(
		event: "tool_call",
		handler: (event: ToolCallEvent, ctx: GuardContext) => unknown,
	): void;
};

export default function guard(
	h: Kind,
	root?: string,
	home = homedir(),
	level = (sandbox: string) => sandboxDownTarget(sandbox, root, home),
	standing = (sandbox: string) => sandboxLandStanding(sandbox, home),
) {
	const trusted = TRUSTED[h.name] ?? new Set<string>();
	return (pi: GuardApi) => {
		pi.on("tool_call", (event, ctx) => {
			if (trusted.has(event.toolName)) return;

			if (event.toolName === "bash") {
				const command = String(event.input?.command ?? "");
				const landing = landPermission(command, standing);
				if (landing?.decision === "deny")
					return { block: true, reason: landing.reason };
				if (landing?.decision === "ask") {
					if (!ctx.hasUI || !ctx.ui) return { block: true, reason: landing.reason };
					return ctx.ui
						.confirm("Land container?", `${landing.action} ${landing.sandbox}?`)
						.then((approved) =>
							approved ? undefined : { block: true, reason: landing.reason },
						);
				}
				if (landing) return;
				const down = downPermission(command, level);
				if (down?.decision === "deny") return { block: true, reason: down.reason };
				if (down?.decision === "ask") {
					if (!ctx.hasUI || !ctx.ui) return { block: true, reason: down.reason };
					return ctx.ui
						.confirm("Close container?", `Run fleet down ${down.sandbox}?`)
						.then((approved) =>
							approved ? undefined : { block: true, reason: down.reason },
						);
				}
				if (down) return;
			}

			const payload = translate(event.toolName, event.input ?? {});
			if (!payload)
				return { block: true, reason: unknownTool(event.toolName) };

			const homeWrite = ownConfig(payload.tool_name, payload.tool_input, ctx.cwd, home);
			if (homeWrite === "deny") return { block: true, reason: OWN_CONFIG };
			if (homeWrite === "ask") {
				if (!ctx.hasUI || !ctx.ui) return { block: true, reason: OWN_CONFIG_UNREAD };
				return ctx.ui
					.confirm("Command in a harness home", String(event.input?.command ?? ""))
					.then((approved) =>
						approved ? undefined : { block: true, reason: OWN_CONFIG_UNREAD },
					);
			}

			const host = hostAt(ctx.cwd, root, home);
			const verdict = decide(payload.tool_name, payload.tool_input, host);
			if (verdict.decision !== "allow") return { block: true, reason: verdict.reason };

			const command = "command" in payload.tool_input ? String(payload.tool_input.command) : "";
			const fetching = payload.tool_name === "Bash" ? fetchQuestion(command, host.levels) : undefined;
			const question = fetching ?? trackerEditQuestion(payload.tool_name, payload.tool_input);
			if (!question) return;
			if (!ctx.hasUI || !ctx.ui) return { block: true, reason: question };
			return ctx.ui
				.confirm(fetching ? "Fetch from a remote?" : "Replace Linear text?", fetching ? command : JSON.stringify(payload.tool_input))
				.then((approved) => (approved ? undefined : { block: true, reason: question }));
		});
	};
}
