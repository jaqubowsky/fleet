import { loadProfiles, profileFor, repoName, type Profile } from "../profile/profile.ts";
import type { Io } from "./io.ts";

export function containerLinearServer(profile: Profile): string | undefined {
	return profile.container.linear === "none" ? undefined : profile.container.linearServer;
}

export function checkoutLinearServer(root: string, checkout: string, io: Io): string | undefined {
	let name: string;
	try {
		name = repoName(io.git(["remote", "get-url", "origin"], checkout));
	} catch {
		return undefined;
	}
	return name ? containerLinearServer(profileFor(loadProfiles(io.read, root, io.home), name)) : undefined;
}

export function linearLogins(servers: (string | undefined)[], io: Io): string[] {
	const wanted = new Set(servers.filter((server) => server !== undefined));
	if (wanted.size === 0) return [];
	let listed: unknown;
	try {
		listed = JSON.parse(io.sbx(["mcp", "ls", "--json"], { quiet: true }));
	} catch {
		return [];
	}
	if (!Array.isArray(listed)) return [];
	return listed
		.filter((row) => wanted.has(row?.name) && row?.status === "needs-auth")
		.map(
			(row) =>
				`Linear server ${row.name} needs a login, so containers read no Linear: the person runs \`sbx mcp auth ${row.name}\` in a terminal, opens the URL it prints and finishes the login while the command waits`,
		);
}
