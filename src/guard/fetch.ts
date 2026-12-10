import { argvsOf } from "./argv.ts";
import { gitCall } from "./git.ts";
import type { HostLevels } from "./policy.ts";

const FETCHING = new Set(["fetch", "pull"]);

export function fetchQuestion(command: string, levels: () => HostLevels): string | undefined {
	const fetches = argvsOf(command)
		.map(gitCall)
		.some((call) => call !== undefined && FETCHING.has(call.subcommand));
	return fetches && levels().fetch !== "auto"
		? "A git fetch or pull reaches a remote, which on the host runs only on the person's word; this dialog asks for it."
		: undefined;
}
