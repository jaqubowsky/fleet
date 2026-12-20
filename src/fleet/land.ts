import { basename } from "node:path";
import { repoName } from "../profile/profile.ts";
import { type Io, NoAnswer } from "./io.ts";
import { slug } from "./name.ts";
import { repoProfile } from "./permissions.ts";
import {
	repositoryCheckout,
	repositoryManifest,
	type RepositoryManifest,
	saveRepositories,
} from "./repositories.ts";
import { sandboxes } from "./status.ts";

type LandInput = {
	sandbox: string;
	repo: string;
	root: string;
	sign?: boolean;
	push?: boolean;
	force?: boolean;
	branch?: string;
	base?: string;
};

type Entry = RepositoryManifest["repositories"][number];

type Landing = {
	entry: Entry;
	branch: string;
	signs: boolean;
	pushes: boolean;
	refs: string;
	head?: string;
};

const NO_REF = "0".repeat(40);

export function baseBranch(repo: string, io: Io): string {
	for (const candidate of [
		"origin/HEAD",
		"origin/main",
		"origin/master",
		"main",
		"master",
	]) {
		try {
			io.git(["rev-parse", "--verify", "--quiet", candidate], repo);
			return candidate === "origin/HEAD"
				? io.git(["rev-parse", "--abbrev-ref", "origin/HEAD"], repo)
				: candidate;
		} catch {
			continue;
		}
	}
	throw new Error(`no base branch in ${repo}`);
}

export function isBase(base: string, branch: string): boolean {
	return base === branch || base.endsWith(`/${branch}`);
}

export function landRefusal(
	checkout: { branch: string; dirty: number },
	checkedOut: string[],
	base: string,
): string | undefined {
	if (checkout.dirty)
		return `${checkout.dirty} uncommitted file(s) in the container on ${checkout.branch}; commit or discard there first`;
	if (!checkout.branch) return "container is on a detached HEAD";
	if (isBase(base, checkout.branch))
		return `${checkout.branch} is the base branch; give the work its own branch in the container first`;
	if (checkedOut.includes(checkout.branch))
		return `${checkout.branch} is checked out in the host repository; switch away first`;
	return undefined;
}

const PROMPT_WAIT_MS = 120_000;

class Unapproved extends Error {}

function unapproved(entry: Entry, step: string, error: unknown): unknown {
	if (!(error instanceof NoAnswer)) return error;
	return new Unapproved(
		`${entry.name}: git ${step} gave no answer within ${PROMPT_WAIT_MS / 1000}s, most often a Touch ID prompt nobody approved; approve it when it shows and land again`,
	);
}

function fromOrigin(entry: Entry, args: string[], io: Io): string {
	try {
		return io.git(args, entry.repo, { timeoutMs: PROMPT_WAIT_MS });
	} catch (error) {
		throw unapproved(entry, args[0], error);
	}
}

export function landedRef(sandbox: string, entry: Entry): string {
	return `refs/fleet/${sandbox}/${slug(basename(entry.workspace))}/landed`;
}

export function isAncestor(
	repo: string,
	ancestor: string,
	descendant: string,
	io: Io,
): boolean {
	try {
		io.git(["merge-base", "--is-ancestor", ancestor, descendant], repo);
		return true;
	} catch {
		return false;
	}
}

export function onRemote(
	sandbox: string,
	workspace: string,
	head: string,
	io: Io,
): boolean {
	return (
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				`cd "$1" && git for-each-ref --contains "$2" --format='%(refname)' refs/remotes`,
				"--",
				workspace,
				head,
			],
			{ quiet: true },
		) !== ""
	);
}

export function land(input: LandInput, io: Io): void {
	const manifest = repositoryManifest(input.sandbox, io);
	const entries = manifest?.repositories ?? [probed(input, io)];
	if (input.repo !== entries[0].repo)
		throw new Error(
			`${input.sandbox} belongs to ${entries[0].repo}, not ${input.repo}`,
		);
	const landings: Landing[] = entries.map((entry) => {
		const { host } = repoProfile(input.root, entry.name, io);
		return {
			entry,
			branch: entry.branch,
			signs: input.sign === true || host.sign !== "none",
			pushes: host.push !== "none",
			refs: landedRef(input.sandbox, entry).slice(0, -"/landed".length),
		};
	});
	try {
		for (const { entry, pushes } of landings)
			if (input.push && !pushes)
				throw new Error(
					`${entry.name}: this repository's profile gives the host no push (host.push is none in ~/.fleet/config/repos.json or host/repos.json); the branch reaches GitHub another way`,
				);
		io.sbx(["exec", input.sandbox, "true"], { quiet: true });
		const working =
			landings.length > 1
				? landings.filter((landing) => !idle(landing, input.sandbox, io))
				: landings;
		for (const { entry, head } of landings)
			if (!working.some((landing) => landing.entry === entry))
				io.log(
					`${entry.name}: nothing to land, ${head} is the recorded base or a detached commit its origin holds`,
				);
		if (!working.length)
			throw new Error(
				"nothing to land: every repository sits on its recorded base or on a detached commit its origin holds",
			);
		if ((input.branch || input.base) && working.length > 1)
			throw new Error(
				`--branch and --base name one repository; ${working.map(({ entry }) => entry.name).join(", ")} hold work`,
			);
		if (input.branch) working[0].branch = input.branch;
		if (input.base) working[0].entry.base = input.base;
		const moved = input.branch && input.branch !== working[0].entry.branch
			? moveAnchor(working[0], io)
			: false;
		if (moved && manifest) saveRepositories(input.sandbox, manifest.task, manifest, io);
		for (const landing of working)
			fetch(landing, input.sandbox, input.push === true || Boolean(input.base), io);
		const moves = working.map((landing) => preflight(landing, input, io));
		if (input.base && manifest) {
			saveRepositories(input.sandbox, manifest.task, manifest, io);
			io.log(
				`${working[0].entry.name}: base recorded as origin/${input.base} at ${working[0].entry.baseSha}`,
			);
		}
		for (const [index, landing] of working.entries())
			move(landing, moves[index], input.sandbox, io);
		for (const landing of working)
			if (landing.signs) sign(landing, io);
			else
				io.log(
					`${landing.entry.name}: unsigned commits stay unsigned; rerun with --sign to sign them (one Touch ID tap per commit)`,
				);
		if (input.push) for (const landing of working) push(landing, input.force === true, io);
	} finally {
		for (const landing of landings) io.log(progress(landing, io));
	}
}

function moveAnchor(landing: Landing, io: Io): boolean {
	const { entry, refs, branch } = landing;
	const anchored = ref(entry.repo, `${refs}/landed`, io);
	if (anchored && !isAncestor(entry.repo, anchored, `refs/heads/${branch}`, io)) {
		const base = `origin/${entry.base}`;
		fromOrigin(entry, ["fetch", "--quiet", "origin", entry.base], io);
		if (!onBase(entry.repo, anchored, base, io))
			throw new Error(
				`${entry.name}: ${refs}/landed anchors ${entry.branch}, which ${base} does not hold yet; land ${entry.branch} without --branch, or land ${branch} once ${entry.branch} is merged`,
			);
		io.log(`${entry.name}: ${entry.branch} is merged into ${base}; the anchor moves to ${branch}`);
	}
	entry.branch = branch;
	return true;
}

function idle(landing: Landing, sandbox: string, io: Io): boolean {
	const { entry } = landing;
	const checkout = repositoryCheckout(io, sandbox, entry.workspace);
	landing.head = checkout.head;
	return (
		!checkout.dirty &&
		(checkout.head === entry.baseSha ||
			(!checkout.branch &&
				onRemote(sandbox, entry.workspace, checkout.head, io)))
	);
}

function probed(input: LandInput, io: Io): Entry {
	const repo =
		sandboxes(io).find((s) => s.name === input.sandbox)?.workspaces[0] ??
		input.repo;
	return {
		repo,
		name: repoName(io.git(["remote", "get-url", "origin"], repo)),
		base: baseBranch(repo, io).replace(/^origin\//, ""),
		baseSha: "",
		branch: repositoryCheckout(io, input.sandbox, repo).branch,
		workspace: repo,
		served: "",
	};
}

function fetch(
	landing: Landing,
	sandbox: string,
	fetchesBase: boolean,
	io: Io,
): void {
	const { entry, branch } = landing;
	io.git(
		[
			"-c",
			"fetch.fsckObjects=true",
			"fetch",
			"--quiet",
			"--no-tags",
			"--no-recurse-submodules",
			"--upload-pack",
			`sbx exec -i ${sandbox} git-upload-pack`,
			entry.workspace,
			`+refs/heads/${branch}:${landing.refs}/incoming`,
		],
		entry.repo,
	);
	if (!landing.signs && !fetchesBase) return;
	try {
		fromOrigin(entry, ["fetch", "--quiet", "origin", entry.base], io);
	} catch (error) {
		if (error instanceof Unapproved) throw error;
		throw new Error(
			`${entry.name}: ${(error as Error).message}\nwhen origin deleted ${entry.base} after its merge, land with --base <the branch the work now builds on>`,
		);
	}
	try {
		fromOrigin(entry, ["fetch", "--quiet", "origin", branch], io);
	} catch (error) {
		if (error instanceof Unapproved) throw error;
	}
}

type Move = {
	incoming: string;
	host: string;
	landed: string;
	recorded: string;
	forward: boolean;
};

function preflight(landing: Landing, input: LandInput, io: Io): Move {
	const { entry, branch } = landing;
	const checkout = repositoryCheckout(io, input.sandbox, entry.workspace);
	landing.head = checkout.head;
	const checkedOut = io
		.git(["worktree", "list", "--porcelain"], entry.repo)
		.split("\n")
		.filter((line) => line.startsWith("branch refs/heads/"))
		.map((line) => line.slice("branch refs/heads/".length));
	const refusal = landRefusal(
		{ dirty: checkout.dirty, branch: input.branch ?? checkout.branch },
		checkedOut,
		`origin/${entry.base}`,
	);
	if (refusal) throw new Error(`${entry.name}: ${refusal}`);
	if (!input.branch && checkout.branch !== branch)
		throw new Error(
			`${entry.name}: expected branch ${branch}, found ${checkout.branch}`,
		);
	const incoming = io.git(["rev-parse", `${landing.refs}/incoming`], entry.repo);
	if (checkout.branch === branch && incoming !== checkout.head)
		throw new Error(
			`${entry.name}: ${branch} moved in the container while it was fetched; nothing moved here`,
		);
	if (input.base)
		entry.baseSha = io.git(
			["merge-base", incoming, `origin/${entry.base}`],
			entry.repo,
		);
	if (entry.baseSha && !isAncestor(entry.repo, entry.baseSha, incoming, io))
		throw new Error(
			`${entry.name}: ${incoming} does not descend from the recorded base ${entry.baseSha}; when the branch was rebased onto another branch, land with --base <that branch>`,
		);
	const host = ref(entry.repo, `refs/heads/${branch}`, io);
	const recorded = ref(entry.repo, `${landing.refs}/landed`, io);
	const forward = !host || isAncestor(entry.repo, host, incoming, io);
	const landed =
		recorded ||
		(forward ? "" : mirrored(entry.repo, input.sandbox, branch, host, io));
	const anchored = forward || Boolean(landed && isAncestor(entry.repo, landed, incoming, io));
	const merged = anchored || onBase(entry.repo, host, `origin/${entry.base}`, io);
	if (!merged && !input.force)
		throw new Error(
			`${entry.name}: ${branch} in the container descends neither from ${branch} here nor from what was last landed, so importing it would drop what this repo already holds, signatures included; when the container rebased it, land with --force, which replaces ${branch} here and pushes it with a lease; otherwise resync the container with git fetch origin && git reset --hard origin/${branch}`,
		);
	if (!anchored)
		io.log(
			merged
				? `${entry.name}: ${branch} here holds only commits origin/${entry.base} already has, so the container's ${branch} replaces it`
				: `${entry.name}: --force: the container's rebased ${branch} replaces ${branch} here`,
		);
	return { incoming, host, landed, recorded, forward: forward || !anchored };
}

function onBase(repo: string, branch: string, base: string, io: Io): boolean {
	return !io.git(["cherry", base, branch], repo).split("\n").some((line) => line.startsWith("+"));
}

function mirrored(
	repo: string,
	sandbox: string,
	branch: string,
	host: string,
	io: Io,
): string {
	const mirror = ref(repo, `refs/sandboxes/${sandbox}/${branch}`, io);
	const tree = (commit: string) =>
		io.git(["rev-parse", `${commit}^{tree}`], repo);
	return mirror && tree(mirror) === tree(host) ? mirror : "";
}

function move(landing: Landing, plan: Move, sandbox: string, io: Io): void {
	const { entry, branch } = landing;
	const target = plan.forward
		? plan.incoming
		: rebuild(entry.repo, plan, io);
	io.git(["update-ref", "--stdin"], entry.repo, {
		input: [
			"start",
			`update refs/heads/${branch} ${target} ${plan.host || NO_REF}`,
			`update ${landing.refs}/landed ${plan.incoming} ${plan.recorded || NO_REF}`,
			"prepare",
			"commit",
			"",
		].join("\n"),
	});
	io.log(`${entry.name}: ${branch} <- ${sandbox} (base origin/${entry.base})`);
	io.log(
		io.git(
			["--no-pager", "log", "--format=%h %G? %s", `origin/${entry.base}..${branch}`],
			entry.repo,
		),
	);
	io.log(
		io.git(
			["--no-pager", "diff", "--shortstat", `origin/${entry.base}...${branch}`],
			entry.repo,
		),
	);
}

function rebuild(repo: string, plan: Move, io: Io): string {
	const mapped = new Map([[plan.landed, plan.host]]);
	for (const commit of io
		.git(
			[
				"rev-list",
				"--reverse",
				"--topo-order",
				"--ancestry-path",
				`${plan.landed}..${plan.incoming}`,
			],
			repo,
		)
		.split("\n")
		.filter(Boolean))
		mapped.set(commit, recreate(repo, commit, mapped, false, io));
	return mapped.get(plan.incoming)!;
}

function recreate(
	repo: string,
	commit: string,
	mapped: Map<string, string>,
	signs: boolean,
	io: Io,
): string {
	const raw = io.git(["cat-file", "commit", commit], repo);
	const split = raw.indexOf("\n\n");
	const header = split < 0 ? raw : raw.slice(0, split);
	const message = split < 0 ? "" : raw.slice(split + 2);
	const tree = /^tree (\S+)$/m.exec(header)![1];
	const parents = [...header.matchAll(/^parent (\S+)$/gm)].map((m) => m[1]);
	const [, name, email, date] = /^author (.*) <(.*)> (\d+ [+-]\d{4})$/m.exec(
		header,
	)!;
	return io.git(
		[
			"commit-tree",
			...(signs ? ["-S"] : []),
			tree,
			...parents.flatMap((parent) => ["-p", mapped.get(parent) ?? parent]),
		],
		repo,
		{
			env: {
				GIT_AUTHOR_NAME: name,
				GIT_AUTHOR_EMAIL: email,
				GIT_AUTHOR_DATE: date,
			},
			input: `${message}\n`,
			timeoutMs: signs ? PROMPT_WAIT_MS : undefined,
		},
	);
}

function sign(landing: Landing, io: Io): void {
	const { entry, branch } = landing;
	const published = ref(entry.repo, `refs/remotes/origin/${branch}`, io);
	const tip = io.git(["rev-parse", `refs/heads/${branch}`], entry.repo);
	const mapped = new Map<string, string>();
	for (const line of io
		.git(
			[
				"log",
				"--reverse",
				"--topo-order",
				"--format=%H %G? %P",
				tip,
				"--not",
				`origin/${entry.base}`,
				...(published ? [published] : []),
			],
			entry.repo,
		)
		.split("\n")
		.filter(Boolean)) {
		const [commit, verdict, ...parents] = line.split(" ");
		if (verdict !== "G" || parents.some((parent) => mapped.has(parent))) {
			try {
				mapped.set(commit, recreate(entry.repo, commit, mapped, true, io));
			} catch (error) {
				throw unapproved(entry, "commit-tree -S", error);
			}
		}
	}
	const signed = mapped.get(tip);
	if (!signed) return;
	io.git(["update-ref", `refs/heads/${branch}`, signed, tip], entry.repo);
	io.log(`${entry.name}: ${mapped.size} commit(s) signed on ${branch}`);
}

function push(landing: Landing, force: boolean, io: Io): void {
	const { entry, branch } = landing;
	const tip = io.git(["rev-parse", `refs/heads/${branch}`], entry.repo);
	const remote = fromOrigin(entry, ["ls-remote", "--heads", "origin", `refs/heads/${branch}`], io).split(/\s+/)[0];
	if (remote === tip) return;
	try {
		fromOrigin(
			entry,
			[
				"push",
				"--quiet",
				"-u",
				...(force && remote ? [`--force-with-lease=refs/heads/${branch}:${remote}`] : []),
				"origin",
				`refs/heads/${branch}:refs/heads/${branch}`,
			],
			io,
		);
	} catch (error) {
		if (error instanceof Unapproved) throw error;
		throw new Error(
			`${entry.name}: ${branch} stayed local: ${(error as Error).message}\n${force ? "origin moved since it was read; fetch, look at what it holds, and land again" : "the branch is no longer a fast-forward of origin; land with --force to push it with a lease"}`,
		);
	}
	io.log(`${entry.name}: ${branch} -> origin`);
}

function progress(landing: Landing, io: Io): string {
	const { entry, branch } = landing;
	const host = ref(entry.repo, `refs/heads/${branch}`, io);
	const origin = ref(entry.repo, `refs/remotes/origin/${branch}`, io);
	const verdict = host
		? io.git(["log", "-1", "--format=%G?", host], entry.repo)
		: "-";
	return `${entry.name}: container ${landing.head ?? "?"}, host ${host || "none"}, origin/${branch} ${origin || "none"}, tip ${verdict}`;
}

function ref(repo: string, name: string, io: Io): string {
	return io.git(["for-each-ref", "--format=%(objectname)", name], repo);
}
