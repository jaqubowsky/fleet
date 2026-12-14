import { homedir } from "node:os";
import { resolve } from "node:path";
import { type AgentName, CLI, SEATS } from "../harness.ts";
import { render } from "../render/render.ts";
import {
	artifacts,
	build,
	copy,
	down,
	exec,
	ls,
	peek,
	renderHost,
	resolveSandbox,
	start,
	steer,
	stop,
} from "./commands.ts";
import { benchRun } from "./bench.ts";
import { evalCompare, evalRun } from "./evals.ts";
import { init } from "./init.ts";
import { containerPatch } from "./diff.ts";
import { realIo, seatOf } from "./io.ts";
import { land } from "./land.ts";
import { overlap } from "./overlap.ts";
import { permissions } from "./permissions.ts";
import { repositoryManifest } from "./repositories.ts";
import { loadProfiles } from "../profile/profile.ts";
import { claudeAccounts, describeAccounts, FORWARDER_PORT, readLedger, accountOf, readToken, useAccount } from "./account.ts";
import { forwarder } from "./forwarder.ts";
import { askHidden, keychain, listTokens, setToken } from "./tokens.ts";
import { up } from "./up.ts";
import { jsonLines, sessionScope, watch } from "./watch.ts";

const home = homedir();
const root = process.env.FLEET_ROOT ?? resolve(import.meta.dirname, "../..");
const seat = process.env.FLEET_SEAT;
const io = realIo(
	home,
	seat && Object.hasOwn(SEATS, seat) ? SEATS[seat as AgentName] : undefined,
);

const usage = `usage:
  ${CLI} up <label> [--repo <path> ...] [--pi|--claude] [--branch <name>] [--base <name> ...] [--model <model>] [--image my-claude:<tag>|my-pi:<tag>] [--base-commit <sha>] [--memory 8g] [--cpus 4]   clone one repo, or repeat --repo for N private repos (first primary, additional clones imported via Git bundles); each takes its own fetched origin base and branch, one --base applies to all and one --base per repo selects bases in --repo order, --branch names a branch in each, never the default; bind each profile, lay out the task directory with permissions.md and, when ~/.fleet/config/projects holds an overlay, project.md, start the container's agent in a Herdr app tab, the seat's own without --pi|--claude, send nothing; --image runs a tag fleet build --tag built in place of the seat's image and records it on the sandbox; --base-commit starts a new branch at that commit of the base branch and records the base as frozen
  ${CLI} init <repo>                                  lay the project seed out in <repo>: AGENTS.md, spec/vision.md; a file already there stays as it is
  ${CLI} profile [<repo>] [--apply [--brief]]         what ~/.fleet/config/repos.json, then host/repos.json, lets each seat do in <repo>, a checkout (default here) or owner/name, then its ~/.fleet/config/projects overlay; --apply sets the checkout's commit.gpgsign, where the host pushes on its own an HTTPS origin, and registers the host Linear server in both pi and Claude for this checkout, from a host session or plain shell; --brief prints only what --apply changed and a line for a checkout 500 commits or more behind its default branch as last fetched, and nothing outside a GitHub checkout, for a session start
  ${CLI} tokens [set <name>]                          list every keychain:<name> GitHub token the profiles name, marking the ones missing from the macOS keychain, never a value; set <name> asks for the token with echo off and stores it there, where up binds it for containers and the gh on PATH reads it for the repository it runs in; run it yourself
  ${CLI} account [set <name>|use <name> [<sandbox>...]|serve]   the Anthropic account each container bills, the default and each sandbox's own; set <name> asks for the account's setup-token with echo off and stores it in the macOS keychain; use <name> makes it the default from every container's next request, or moves the named sandboxes; up gives a sandbox the account of FLEET_CLAUDE_ACCOUNT when set; serve runs the forwarder on 127.0.0.1:18080 that swaps a container's key for the account's token, as launchd starts it; set is yours to run
  ${CLI} ls                                           containers with the agent status hc reports; branch, dirty count and SHA for each repo
  ${CLI} patch <sandbox>                             print the container's changes as one patch, the diff the Changes panel shows
  ${CLI} overlap [--repo <path>]                     for the running containers of one repository (default here): the files two or more of them change, and the new files or directories two or more of them add in one directory under the same leading number, such as a migration or ADR number; each branch counted from its merge base with its base, uncommitted and untracked work included
  ${CLI} peek <sandbox> [--lines 40]                  each repo's branch, dirty count, SHA, git status, log, diff, install log and the terminal tail
  ${CLI} stop <sandbox>                              close the container's tab and stop it without removing files; release container resources
  ${CLI} start <sandbox>                             open a new Herdr app tab for a stopped container, or a running one whose tab closed, and resume the last saved agent session; send no prompt
  ${CLI} steer <sandbox> <text...>                    send the container's agent this text
  ${CLI} exec <sandbox> -- <command...>               run it in the container workspace; one quoted argument runs as a shell line
  ${CLI} artifacts [--repo <path>]                    each task's files with size and age, its folders folded to one line
  ${CLI} copy <src> <dst>                             sbx cp; one side is <sandbox>:<path>
  ${CLI} land <sandbox> [--branch <name>] [--base <name>] [--sign] [--push] [--force]   fetch every repo's branch from the sandbox, preflight all, then move each host branch; signs per profile or with --sign, --push pushes after every repo is signed; a rerun resumes, pushes stay fast-forward; --force takes a branch the container rebased, replaces the host branch with it and pushes with a lease on what origin held; skips a repo on its recorded base or detached at a commit its origin holds; --branch lands another branch and records it for every later land, --base records the branch the work now builds on, both for the one repo with work
  ${CLI} down <sandbox> [--force]                     write logs/usage.json from the task's sessions and logs/memory.json from the guest's peak and anon memory and its high and oom counts, close the tab, remove the container; a head on its recorded base or on its clone's origin counts as landed; the task directory stays
  ${CLI} build [--pi|--claude] [--tag <variant>] [--root <worktree>]   render the container seat and rebuild that agent's image from it, the seat's own without a flag; --tag builds my-<agent>:<variant> beside v1 with its own stamp, --root renders from that harness checkout
  ${CLI} bench run --image my-claude:<tag> --tasks <id,...> [--reps 1] [--parallel 1] [--timeout 180] [--repo <path>]   for each task of ~/.fleet/bench/tasks (a directory per id: ticket.md, task.json naming its frozen base, and runbook/ when the shared one already holds the answer) and each rep in that order: up from the tag on the task's frozen base under ~/.fleet/bench/runs/<tag>/<task>-<rep>/ with its own runbook copy, the seed's runbook/ when it has one, and push, pr and linear none, write the ticket, steer delivery, wait for the settle or --timeout minutes, then keep diff.patch, usage.json and result.json, which counts the screenshots read and browser runs, beside the task directory and stop the container; prints the down commands, which stay yours
  ${CLI} eval run --variant <harness root> --cases <id,...> [--reps 1]   render that committed checkout's container rules into ~/.fleet/bench/evals/config, then for each case of ~/.fleet/bench/evals/cases (a directory per id: case.json naming the source transcript line and the kind, bad for a mistake the baseline makes, guard for behaviour it already has, control for work the change must leave alone; prompt.md at the decision; fixture/ the repository state; check.json the expectations, each a tool-name pattern with an optional input pattern or a final-text pattern, optionally absent) and each rep run one fresh headless agent turn there on a scratch copy of its fixture, reads allowed and every other call denied, and keep each stream transcript and result.json with pass count, cost and tokens under ~/.fleet/bench/evals/runs/<variant commit>/<case>/
  ${CLI} eval compare <baseline> <variant>          per case, the pass counts of two variant commits side by side with the case's kind (bad, guard or control); a bad case the baseline passes in half its reps or more is invalid, and a changed prompt or check is not comparable
  ${CLI} render [--seat host|container] [--out <dir>]  render the seat's rules, skills, agents and settings into its home, or a seat into <dir>
  ${CLI} watch [<sandbox>...] [--every] [--json]      print a [fleet] line each time a container this session put up, started or steered, or one named, settles; --every follows every container; --json prints each wake, notice and watched set as one JSON line

  <sandbox> is the container name, which is also its tab name
  --repo <path> picks the repository for up, land and artifacts, and defaults to the current directory; up accepts it repeatedly, primary first; multi-repo land uses the recorded primary`;

const BARE = new Set([
	"apply",
	"brief",
	"force",
	"push",
	"sign",
	"pi",
	"claude",
	"json",
	"every",
]);

export function flags(
	args: string[],
	allowed: string[],
): { opts: Record<string, string | true | string[]>; rest: string[] } {
	const opts: Record<string, string | true | string[]> = {};
	const rest: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === "--") {
			rest.push(...args.slice(i + 1));
			break;
		}
		if (!arg.startsWith("--")) {
			rest.push(arg);
			continue;
		}
		const name = arg.slice(2);
		if (!allowed.includes(name))
			throw new Error(`unknown option --${name}\n${usage}`);
		if (BARE.has(name)) {
			opts[name] = true;
			continue;
		}
		const next = args[i + 1];
		if (next === undefined || next.startsWith("--"))
			throw new Error(`missing value for --${name}`);
		const value = args[++i];
		const previous = opts[name];
		const repeatable = name === "repo" || name === "base";
		opts[name] =
			repeatable && typeof previous === "string"
				? [previous, value]
				: repeatable && Array.isArray(previous)
					? [...previous, value]
					: value;
	}
	return { opts, rest };
}

function need(value: string | undefined, what: string): string {
	if (!value) throw new Error(`missing ${what}\n${usage}`);
	return value;
}

function kindOf(
	opts: Record<string, string | true | string[]>,
): AgentName | undefined {
	if (opts.pi && opts.claude)
		throw new Error("--pi and --claude exclude each other");
	return opts.pi ? "pi" : opts.claude ? "claude" : undefined;
}

function running(name: string, read: string | undefined): string {
	if (read === undefined) throw new Error(`${name} is not running, so its checkout is not read; fleet start ${name} runs it`);
	return read;
}

function sandboxOf(value: string | undefined) {
	return resolveSandbox(need(value, "sandbox"), io);
}

function checkout(path: string): string {
	const full = resolve(path);
	if (!io.stat(full)?.dir)
		throw new Error(`--repo takes the path of a checkout; ${full} is not a directory`);
	return full;
}

function count(value: string | true | string[] | undefined, fallback: number, what: string): number {
	const n = value === undefined ? fallback : Number(value);
	if (!Number.isInteger(n) || n < 1) throw new Error(`--${what} takes a whole number from 1`);
	return n;
}

function repoOf(opts: Record<string, string | true | string[]>): string {
	if (Array.isArray(opts.repo))
		throw new Error("--repo may only be repeated for fleet up");
	return checkout(typeof opts.repo === "string" ? opts.repo : process.cwd());
}

const commands: Record<string, (args: string[]) => Promise<void> | void> = {
	async up(args) {
		const { opts, rest } = flags(args, [
			"repo",
			"branch",
			"base",
			"model",
			"image",
			"base-commit",
			"memory",
			"cpus",
			"pi",
			"claude",
		]);
		const repos = Array.isArray(opts.repo)
			? opts.repo.map(checkout)
			: [repoOf(opts)];
		const bases = opts.base;
		if (Array.isArray(bases) && bases.length !== repos.length)
			throw new Error("repeat --base once for each --repo, in the same order");
		await up(
			{
				repo: repos[0],
				repos: repos.slice(1),
				label: need(rest[0], "label"),
				kind: kindOf(opts),
				branch: opts.branch as string | undefined,
				base:
					typeof bases === "string"
						? bases
						: Array.isArray(bases)
							? bases[0]
							: undefined,
				bases: Array.isArray(bases) ? bases : undefined,
				model: opts.model as string | undefined,
				image: opts.image as string | undefined,
				baseCommit: opts["base-commit"] as string | undefined,
				memory: opts.memory as string | undefined,
				cpus: opts.cpus as string | undefined,
				root,
			},
			io,
		);
	},
	init(args) {
		const { rest } = flags(args, []);
		init({ root, repo: resolve(need(rest[0], "repo")) }, io);
	},
	profile(args) {
		const { opts, rest } = flags(args, ["apply", "brief"]);
		const text = permissions(
			{ root, repo: rest[0] ?? process.cwd(), apply: opts.apply === true, brief: opts.apply === true && opts.brief === true },
			io,
		);
		if (text) io.log(text);
	},
	tokens(args) {
		const { rest } = flags(args, []);
		if (rest[0] === "set") {
			const name = need(rest[1], "<name>");
			io.log(setToken(name, () => askHidden(`GitHub token for keychain:${name}: `), keychain));
			return;
		}
		for (const line of listTokens(loadProfiles(io.read, root, home), keychain)) io.log(line);
	},
	account(args) {
		const { rest } = flags(args, []);
		const [verb, name, ...sandboxes] = rest;
		if (verb === "set") {
			const account = need(name, "<name>");
			io.log(setToken(account, () => askHidden(`setup-token for ${account}: `), claudeAccounts));
			return;
		}
		if (verb === "use") {
			io.log(useAccount(need(name, "<name>"), sandboxes, claudeAccounts, io));
			return;
		}
		if (verb === "serve") {
			forwarder(new URL("https://api.anthropic.com"), {
				account: (key) => accountOf(key, readLedger(io)),
				token: readToken,
				log: (line) => io.log(`${new Date().toISOString()} ${line}`),
			}).listen(FORWARDER_PORT, "127.0.0.1");
			return;
		}
		if (verb !== undefined) throw new Error(`${CLI} account takes set, use or serve, not ${verb}`);
		for (const line of describeAccounts(io)) io.log(line);
	},
	ls(args) {
		flags(args, []);
		io.log(ls(io, root));
	},
	overlap(args) {
		const { opts } = flags(args, ["repo"]);
		io.log(overlap(repoOf(opts), io));
	},
	patch(args) {
		const { rest } = flags(args, []);
		const name = sandboxOf(rest[0]).name;
		io.log(running(name, containerPatch(name, io)));
	},
	peek(args) {
		const { opts, rest } = flags(args, ["lines"]);
		io.log(peek(sandboxOf(rest[0]).name, io, Number(opts.lines ?? 40)));
	},
	stop(args) {
		const { rest } = flags(args, []);
		stop(sandboxOf(rest[0]), io);
	},
	async start(args) {
		const { rest } = flags(args, []);
		await start(sandboxOf(rest[0]), root, io);
	},
	steer(args) {
		const { rest } = flags(args, []);
		const [sandbox, ...text] = rest;
		steer(sandboxOf(sandbox), need(text.join(" "), "text"), io, root);
	},
	exec(args) {
		const { rest } = flags(args, []);
		const sandbox = sandboxOf(rest[0]);
		if (sandbox.status === "stopped") throw new Error(`${sandbox.name}: stopped; run ${CLI} start ${sandbox.name} first`);
		exec(sandbox.name, rest.slice(1), io);
	},
	copy(args) {
		const { rest } = flags(args, []);
		copy(need(rest[0], "source"), need(rest[1], "destination"), io);
	},
	artifacts(args) {
		const { opts } = flags(args, ["repo"]);
		io.log(artifacts(repoOf(opts), io));
	},
	land(args) {
		const { opts, rest } = flags(args, ["repo", "branch", "base", "sign", "push", "force"]);
		const sandbox = sandboxOf(rest[0]).name;
		const manifest = repositoryManifest(sandbox, io);
		const requested =
			typeof opts.repo === "string" ? resolve(opts.repo) : undefined;
		if (manifest && requested && requested !== manifest.repositories[0].repo)
			throw new Error(
				`${sandbox} belongs to ${manifest.repositories[0].repo}, not ${requested}`,
			);
		land(
			{
				sandbox,
				repo: manifest?.repositories[0].repo ?? repoOf(opts),
				root,
				branch: opts.branch as string | undefined,
				base: opts.base as string | undefined,
				sign: opts.sign === true,
				push: opts.push === true,
				force: opts.force === true,
			},
			io,
		);
	},
	down(args) {
		const { opts, rest } = flags(args, ["force"]);
		down(sandboxOf(rest[0]).name, { force: opts.force === true }, io);
	},
	build(args) {
		const { opts } = flags(args, ["pi", "claude", "tag", "root"]);
		build(root, kindOf(opts), io, {
			tag: opts.tag as string | undefined,
			source: typeof opts.root === "string" ? checkout(opts.root) : undefined,
		});
	},
	render(args) {
		const { opts } = flags(args, ["seat", "out"]);
		const seat = opts.seat === "container" ? "container" : "host";
		if (opts.seat !== undefined && opts.seat !== seat)
			throw new Error(`--seat takes host or container, not ${opts.seat}`);
		if (typeof opts.out === "string")
			render({ root, agent: seatOf(io).name, seat, out: resolve(opts.out) }, io);
		else if (seat === "host") renderHost(root, io);
		else throw new Error("the container seat needs --out <dir>");
	},
	async bench(args) {
		const { opts, rest } = flags(args, ["image", "tasks", "reps", "parallel", "timeout", "repo"]);
		if (rest[0] !== "run") throw new Error(`${CLI} bench takes run\n${usage}`);
		await benchRun(
			{
				root,
				repo: repoOf(opts),
				image: need(opts.image as string | undefined, "--image"),
				tasks: need(opts.tasks as string | undefined, "--tasks").split(",").filter(Boolean),
				reps: count(opts.reps, 1, "reps"),
				parallel: count(opts.parallel, 1, "parallel"),
				timeoutMs: count(opts.timeout, 180, "timeout") * 60_000,
			},
			io,
		);
	},
	async eval(args) {
		const { opts, rest } = flags(args, ["variant", "cases", "reps"]);
		if (rest[0] === "compare" && rest.length === 3) return evalCompare(rest[1], rest[2], io);
		if (rest[0] !== "run") throw new Error(`${CLI} eval takes run or compare <baseline> <variant>\n${usage}`);
		await evalRun(
			{
				root: checkout(need(opts.variant as string | undefined, "--variant")),
				cases: need(opts.cases as string | undefined, "--cases").split(",").filter(Boolean),
				reps: count(opts.reps, 1, "reps"),
			},
			io,
		);
	},
	async watch(args) {
		const { opts, rest } = flags(args, ["json", "every"]);
		const scope = opts.every ? () => undefined : sessionScope(io, rest);
		if (opts.json) {
			const json = jsonLines(io);
			watch(scope, json.io, json.onWake, json.onTracked);
		} else watch(scope, io);
		await new Promise(() => {});
	},
};

if (process.argv[1] && import.meta.filename === process.argv[1]) {
	const [name, ...rest] = process.argv.slice(2);
	if (!name || ["--help", "-h", "help"].includes(name)) {
		console.log(usage);
		process.exit(0);
	}
	const command = commands[name];
	if (!command) {
		console.error(usage);
		process.exit(2);
	}
	try {
		await command(rest);
	} catch (error) {
		console.error(`${CLI} ${name}: ${(error as Error).message}`);
		process.exit(1);
	}
}
