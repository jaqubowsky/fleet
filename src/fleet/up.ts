import { basename, dirname } from "node:path";
import { codexArgs } from "./codex.ts";
import { INSTALL_LOG, installScript, setupCommand } from "./deps.ts";
import { logEvent } from "./events.ts";
import { agentCache } from "./home.ts";
import { describe, keychainName, repoName, type Profile } from "../profile/profile.ts";
import { type AgentName, CLI, type Kind, KINDS } from "../harness.ts";
import { type Io, seatOf } from "./io.ts";
import { baseBranch, isBase } from "./land.ts";
import { enrol } from "./account.ts";
import { labelInSandboxName, sandboxName, slug } from "./name.ts";
import { projectOverlay, repoProfile } from "./permissions.ts";
import { claudeProject, sessionsDir } from "./sessions.ts";
import {
	artifactsDir,
	taskDir,
	repositoryManifest,
	saveRepositories,
} from "./repositories.ts";
import { sandboxes, type Sandbox } from "./status.ts";
import { fleetTerminals, openTab, terminalOf } from "./terminals.ts";
import { keychainRead } from "./tokens.ts";
import { gitdirOf, parentDir, submodulePaths } from "./submodules.ts";

const IMAGE_SOURCES = [
	"rules",
	"skills",
	"agents",
	"fragments",
	"extensions",
	"sbx",
	"src",
];

export function imageStampPath(kind: Kind, io: Io, image = kind.image): string {
	const stamp = `${io.home}/${agentCache(kind.name)}/image-stamp`;
	return image === kind.image ? stamp : `${stamp}-${image.split(":")[1]}`;
}

const imageSources = (kind: Kind) => [...IMAGE_SOURCES, kind.name];

export function uncommittedImageSources(root: string, kind: Kind, io: Io): string[] {
	const status = io.git(["status", "--porcelain", "--", ...imageSources(kind)], root);
	return status ? status.split("\n").map((line) => line.trimStart().replace(/^\S+\s+/, "")) : [];
}

export function harnessStamp(root: string, kind: Kind, io: Io): string {
	const commit = io.git(["log", "-1", "--format=%h", "--", ...imageSources(kind)], root);
	return uncommittedImageSources(root, kind, io).length
		? `${commit} with uncommitted changes`
		: commit;
}

function staleImage(
	root: string,
	kind: Kind,
	io: Io,
): string | undefined {
	const built = io.read(imageStampPath(kind, io))?.trim();
	const current = harnessStamp(root, kind, io);
	if (built === current) return undefined;
	return `${kind.image} was built from ${built ?? "a harness this command never stamped"}, and the harness is now ${current}: run ${CLI} build --${kind.name} so the container carries today's rules, skills and extensions`;
}

function builtStampPath(task: string): string {
	return `${task}/logs/image-stamp`;
}

export function staleSandbox(
	sandbox: Sandbox,
	root: string,
	io: Io,
): string | undefined {
	const built = io.read(builtStampPath(taskDir(sandbox.workspaces[0], sandbox.name, io)))?.trim();
	const image = repositoryManifest(sandbox.name, io)?.image;
	if (image) {
		const current = io.read(imageStampPath(sandbox.kind, io, image))?.trim();
		if (built === current) return undefined;
		const build = current ? "" : `run ${CLI} build --${sandbox.kind.name} --tag ${image.split(":")[1]}, then `;
		return `${sandbox.name} was built from ${built ? `harness ${built}` : "an unknown harness"}, and ${image} is now ${current ?? "unbuilt"}: ${build}take it down and up again before its next ticket, since it keeps its image until then`;
	}
	const current = harnessStamp(root, sandbox.kind, io);
	if (built === current) return undefined;
	const build = staleImage(root, sandbox.kind, io) ? `run ${CLI} build --${sandbox.kind.name}, then ` : "";
	return `${sandbox.name} was built from ${built ? `harness ${built}` : "an unknown harness"}, and the harness is now ${current}: ${build}take it down and up again before its next ticket, since it keeps its image until then`;
}

export function staleOnce(
	sandbox: Sandbox,
	root: string,
	io: Io,
): string | undefined {
	const stale = staleSandbox(sandbox, root, io);
	const told = `${taskDir(sandbox.workspaces[0], sandbox.name, io)}/logs/stale-told`;
	if (!stale || io.read(told) === stale) return undefined;
	io.write(told, stale);
	return stale;
}

function layoutTask(dir: string, io: Io): void {
	io.mkdir(`${dir}/logs/sessions`);
}

export function agentArgs(
	h: Kind,
	model: string | undefined,
	resume: boolean,
): string[] {
	return [...h.agentArgs, ...(model ? ["--model", model] : []), ...(resume ? [h.resume] : [])];
}

export const TICKET_STUB =
	"Deliver this ticket with skill `deliver-ticket`; the host writes the ticket below this line.\n";

export const SWITCH_TO_BRANCH = `cd "$WORKSPACE_DIR" || exit 1
git fetch --quiet origin "$2" || { echo "cannot refresh origin/$2; refusing stale base" >&2; exit 1; }
base_sha="$(git rev-parse 'FETCH_HEAD^{commit}')" || exit 1
from="origin/$2"
if [ -n "\${3:-}" ]; then
git cat-file -e "$3^{commit}" 2>/dev/null || git fetch --quiet origin "$3" || { echo "cannot fetch $3" >&2; exit 1; }
git merge-base --is-ancestor "$3" "$base_sha" || { echo "$3 is not on origin/$2; refusing a frozen base off the base branch" >&2; exit 1; }
base_sha="$(git rev-parse "$3^{commit}")" || exit 1; from="$base_sha, frozen on origin/$2"; fi
git update-ref refs/fleet/base "$base_sha" || exit 1
if git fetch --quiet origin "$1" 2>/dev/null; then remote_branch="$(git rev-parse 'FETCH_HEAD^{commit}')" || exit 1
else git ls-remote --exit-code --heads origin "$1" >/dev/null 2>&1; status=$?; [ "$status" -eq 2 ] || { echo "cannot check origin/$1; refusing stale branch" >&2; exit 1; }; remote_branch=""; fi
if [ -n "\${3:-}" ] && { [ -n "$remote_branch" ] || git show-ref --verify --quiet "refs/heads/$1"; }; then echo "$1 already exists; a frozen base starts a new branch" >&2; exit 1; fi
if [ -n "$remote_branch" ]; then git switch --quiet -C "$1" "$remote_branch" && echo "$1 continues the existing branch origin/$1"
elif git switch --quiet "$1" 2>/dev/null; then echo "$1 continues the local branch $1"
else git switch --quiet --no-track -c "$1" "$base_sha" && echo "$1 is new from $from"; fi`;

type UpInput = {
	repo: string;
	repos?: string[];
	label: string;
	branch?: string;
	base?: string;
	bases?: string[];
	memory?: string;
	cpus?: string;
	model?: string;
	kind?: AgentName;
	image?: string;
	baseCommit?: string;
	artifacts?: string;
	container?: Partial<Pick<Profile["container"], "push" | "pr" | "linear">>;
	root: string;
};
type RepoPlan = {
	repo: string;
	name: string;
	base: string;
	baseSha: string;
	branch: string;
	workspace: string;
	served: string;
	profile: Profile;
};

function planRepositories(input: UpInput, branch: string, io: Io): RepoPlan[] {
	const repos = [input.repo, ...(input.repos ?? [])];
	if (new Set(repos).size !== repos.length)
		throw new Error("fleet up needs distinct repository paths");
	const workspaceNames = repos.map((repo) => slug(basename(repo)).slice(0, 100));
	const allocated = new Set([workspaceNames[0]]);
	const names = repos.map((repo) => repoName(io.git(["remote", "get-url", "origin"], repo)));
	if (repos.length > 1 && (names.some((name) => !name) || new Set(names.map((name) => name.toLowerCase())).size !== names.length))
		throw new Error("a multi-repository task needs distinct GitHub origins");
	return repos.map((repo, index) => {
		const name = names[index];
		const base =
			input.bases?.[index] ??
			input.base ??
			baseBranch(repo, io).replace(/^origin\//, "");
		if (isBase(base, branch))
			throw new Error(`${branch} is the base branch of ${repo}`);
		let workspace = repo;
		let served = "";
		if (index > 0) {
			const name = workspaceNames[index];
			let checkout =
				workspaceNames.filter((entry) => entry === name).length > 1
					? `${index + 1}-${name}`
					: name;
			while (
				allocated.has(checkout) ||
				(checkout !== name && workspaceNames.includes(checkout))
			)
				checkout = `${index + 1}-${checkout}`;
			allocated.add(checkout);
			workspace = `/tmp/fleet-repos/${checkout}`;
			served = `/.git/fleet-repos/${checkout}.git`;
		}
		return {
			repo,
			name,
			base,
			branch,
			baseSha: "",
			workspace,
			served,
			profile: withLevels(repoProfile(input.root, name, io), input),
		};
	});
}

function withLevels(profile: Profile, input: UpInput): Profile {
	return { ...profile, container: { ...profile.container, ...input.container } };
}

function cloneSecondary(
	plan: RepoPlan,
	sandbox: string,
	task: string,
	io: Io,
): void {
	const bundle = `${task}/${basename(plan.workspace)}.bundle`;
	const guestBundle = `/tmp/${basename(plan.workspace)}.bundle`;
	const refs = [`origin/${plan.base}`];
	for (const ref of [
		`refs/remotes/origin/${plan.branch}`,
		`refs/heads/${plan.branch}`,
	]) {
		if (io.git(["for-each-ref", "--format=%(refname)", ref], plan.repo))
			refs.push(ref);
	}
	io.git(["bundle", "create", bundle, ...refs], plan.repo);
	io.sbx(["cp", bundle, `${sandbox}:${guestBundle}`], { quiet: true });
	io.sbx(
		[
			"exec",
			sandbox,
			"sh",
			"-c",
			'mkdir -p "$(dirname "$2")" "$WORKSPACE_DIR/.git/fleet-repos" && git init --quiet --separate-git-dir="$WORKSPACE_DIR/.git/fleet-repos/$4.git" "$2" && git -C "$2" fetch --quiet "$1" "refs/remotes/origin/*:refs/remotes/origin/*" "refs/heads/*:refs/heads/*" && git -C "$2" remote add origin "$3"',
			"--",
			guestBundle,
			plan.workspace,
			`https://github.com/${plan.name}.git`,
			basename(plan.workspace),
		],
		{ quiet: true },
	);
	io.sbx(
		[
			"exec",
			sandbox,
			"sh",
			"-c",
			`export WORKSPACE_DIR="$1"; shift\n${SWITCH_TO_BRANCH}`,
			"--",
			plan.workspace,
			plan.branch,
			plan.base,
		],
		{ quiet: true },
	);
}

function fetchedBase(plan: RepoPlan, sandbox: string, io: Io): string {
	const sha = io.sbx(
		[
			"exec",
			sandbox,
			"git",
			"-C",
			plan.workspace,
			"rev-parse",
			"refs/fleet/base",
		],
		{ quiet: true },
	);
	if (!/^[0-9a-f]{40,64}$/.test(sha))
		throw new Error(
			`${plan.name}: no verified origin/${plan.base} SHA from the sandbox`,
		);
	return sha;
}

const DETECT_TIMEOUT_MS = 90_000;
const KNOWN_STATUS = new Set(["idle", "done", "working", "blocked"]);

export async function up(
	input: UpInput,
	io: Io,
): Promise<{ sandbox: string; terminal: string }> {
	const seat = seatOf(io);
	const kind = KINDS[input.kind ?? seat.name];
	const repository = kind.image.split(":")[0];
	if (input.image && !input.image.startsWith(`${repository}:`))
		throw new Error(`--image takes a ${repository}:<tag> that ${CLI} build --${kind.name} --tag built, not ${input.image}`);
	const image = input.image ?? kind.image;
	if (input.baseCommit && !/^[0-9a-f]{7,64}$/.test(input.baseCommit))
		throw new Error(`--base-commit takes a commit SHA of the base branch, not ${input.baseCommit}`);
	if ((input.baseCommit || input.artifacts) && input.repos?.length)
		throw new Error("a frozen base or an artifacts root of its own takes one repository; leave out --repo for the others");
	const stale = image === kind.image ? staleImage(input.root, kind, io) : undefined;
	if (stale) io.log(stale);
	input = {
		...input,
		repo: io.git(["rev-parse", "--show-toplevel"], input.repo) || input.repo,
		repos: input.repos?.map(
			(repo) => io.git(["rev-parse", "--show-toplevel"], repo) || repo,
		),
	};
	const sandbox = sandboxName(input.repo, input.label, kind.prefix);
	const name = repoName(io.git(["remote", "get-url", "origin"], input.repo));
	const profile = withLevels(repoProfile(input.root, name, io), input);
	const existing = sandboxes(io).find((s) => s.name === sandbox);
	if (existing && (input.baseCommit || input.image))
		throw new Error(`${sandbox} already exists, and up would only reopen it; --base-commit and --image start a new sandbox, so take it down first`);
	const inner = labelInSandboxName(input.repo, input.label, kind.prefix);
	if (!existing && inner)
		throw new Error(`${input.label} is a sandbox name; its label is ${inner}`);
	const live = terminalOf(sandbox, fleetTerminals(io));
	const task = input.artifacts ? `${input.artifacts}/${sandbox}` : taskDir(input.repo, sandbox, io, input.repos ?? []);
	if (existing) layoutTask(task, io);
	if (existing && input.repos?.length && !repositoryManifest(sandbox, io))
		throw new Error(`${sandbox} already exists with different repositories`);
	if (!existing) {
		const variable = sessionToken(profile);
		if (variable && !io.env(variable))
			throw new Error(
				`${name} takes its container token from ${variable}, and this session has none: start ${seat.name} with ${variable} set, as docs/setup/04-github-tokens.md shows`,
			);
		const openai = !input.model || input.model.startsWith("openai-codex/");
		if (
			kind.codex &&
			openai &&
			!/\bopenai:/.test(io.read(`${io.home}/.config/sbx/credentials.yaml`) ?? "")
		)
			throw new Error(
				`no sbx binding lets openai in, so every model call in ${sandbox} would be a 401: write ~/.config/sbx/credentials.yaml as docs/setup/05-models-and-network.md shows, then run up again`,
			);
		const branch = input.branch ?? slug(input.label);
		const base =
			input.bases?.[0] ??
			input.base ??
			baseBranch(input.repo, io).replace(/^origin\//, "");
		if (isBase(base, branch))
			throw new Error(
				`${branch} is the default branch, and a container never works on it: give the task its own label, or --branch <name>`,
			);
		const plans = planRepositories(input, branch, io);
		const group = plans.length > 1;
		for (const plan of plans) {
			if (plan.profile.container.token !== profile.container.token)
				throw new Error(
					`${plan.name}: a shared sandbox needs the same GitHub credential binding for every repository`,
				);
			if (
				plan.profile.container.linear !== profile.container.linear ||
				plan.profile.container.linearServer !== profile.container.linearServer
			)
				throw new Error(
					`${plan.name}: a shared sandbox needs the same Linear binding for every repository`,
				);
		}
		layoutTask(task, io);
		const shared = `${artifactsDir(input.repo, io)}/runbook`;
		if (input.artifacts && io.stat(shared)?.dir && !io.stat(`${input.artifacts}/runbook`))
			io.run("cp", ["-R", shared, `${input.artifacts}/runbook`]);
		create(input, sandbox, profile, kind, io, task, kind.name === "claude" ? enrol(sandbox, io) : []);
		const built = io.read(imageStampPath(kind, io, image));
		if (built) io.write(builtStampPath(task), built);
		else io.remove(builtStampPath(task));
		logEvent(io, "created", sandbox);
		let locks: number;
		try {
			if (!group && profile.container.push === "auto")
				refuseOtherPrivate(io, sandbox, name);
			seedEnv(io, input.repo, sandbox);
			seedCache(io, input.repo, sandbox, kind);
			if (kind.projectConfig)
				seedProjectConfig(io, input.repo, sandbox, kind.projectConfig);
			if (kind.containerSessions)
				linkSessions(io, sandbox, sessionsDir(task, kind, input.repo), kind.containerSessions, input.repo);
			if (kind.sbxGuidance)
				io.sbx(
					[
						"exec",
						sandbox,
						"sh",
						"-c",
						'f="$(dirname "$WORKSPACE_DIR")/$1"; [ ! -f "$f" ] || sudo truncate -s 0 "$f"',
						"--",
						kind.sbxGuidance,
					],
					{ quiet: true },
				);
			for (const line of io
				.sbx(["exec", sandbox, "sh", "-c", SWITCH_TO_BRANCH, "--", branch, base, ...(input.baseCommit ? [input.baseCommit] : [])], {
					quiet: true,
				})
				.split("\n")
				.filter(Boolean))
				io.log(`${sandbox}: ${line}`);
			plans[0].baseSha = fetchedBase(plans[0], sandbox, io);
			seedSubmodules(io, input.repo, sandbox);
			for (const plan of plans.slice(1)) {
				cloneSecondary(plan, sandbox, task, io);
				plan.baseSha = fetchedBase(plan, sandbox, io);
				seedSubmodules(io, plan.repo, sandbox, plan.workspace);
				seedEnv(io, plan.repo, sandbox, plan.workspace);
				if (kind.projectConfig)
					seedProjectConfig(
						io,
						plan.repo,
						sandbox,
						kind.projectConfig,
						plan.workspace,
					);
			}
			locks = lockfiles(
				io.sbx(
					[
						"exec",
						sandbox,
						"sh",
						"-c",
						'cd "$WORKSPACE_DIR" && git ls-files -- "$@"',
						"--",
						":(glob)**/yarn.lock",
						":(glob)**/pnpm-lock.yaml",
						":(glob)**/package-lock.json",
					],
					{ quiet: true },
				),
			);
		} catch (error) {
			io.sbx(["rm", "-f", sandbox], { quiet: true });
			throw new Error(
				`${sandbox}: setup failed and the container was removed\n${(error as Error).message}`,
			);
		}
		const resources = {
			memory: input.memory ?? profile.resources.memory,
			cpus: input.cpus ?? profile.resources.cpus,
		};
		const allowed = group
			? plans
					.map((plan) =>
						describe(plan.name, {
							...plan.profile,
							container: { ...plan.profile.container, push: "none" },
							resources,
						}),
					)
					.join("\n\n")
			: describe(name, { ...profile, resources });
		io.write(`${task}/permissions.md`, allowed);
		io.log(allowed);
		const overlay = projectOverlay(name, io);
		if (overlay === undefined) io.remove(`${task}/project.md`);
		else io.write(`${task}/project.md`, overlay);
		if (io.read(`${task}/ticket.md`) === undefined)
			io.write(`${task}/ticket.md`, TICKET_STUB);
		const setup = setupCommand(overlay);
		if (locks || setup) {
			io.sbx(
				[
					"exec",
					sandbox,
					"sh",
					"-c",
					`setsid nohup bash -c "$1" >${INSTALL_LOG} 2>&1 </dev/null &`,
					"--",
					installScript(setup),
				],
				{ quiet: true },
			);
			io.log(
				`${sandbox}: created; ${locks} lockfile(s) install in the background, log ${INSTALL_LOG} in the container`,
			);
		} else {
			io.log(
				`${sandbox}: created; no lockfile in the repository, so nothing installs`,
			);
		}
		const repositories = plans.map(
			({ repo, name, base, baseSha, branch, workspace, served }) => ({
				repo,
				name,
				base,
				baseSha,
				branch,
				workspace,
				served,
				...(input.baseCommit ? { frozen: true as const } : {}),
			}),
		);
		saveRepositories(sandbox, task, { version: 1, task, ...(input.image ? { image: input.image } : {}), repositories }, io);
		if (group) {
			for (const plan of plans.slice(1)) {
				const otherOverlay = projectOverlay(plan.name, io);
				if (otherOverlay !== undefined) {
					io.mkdir(`${task}/projects`);
					io.write(`${task}/projects/${basename(plan.workspace)}.md`, otherOverlay);
				}
				const otherSetup = setupCommand(otherOverlay);
				const otherLocks = lockfiles(
					io.sbx(
						[
							"exec",
							sandbox,
							"sh",
							"-c",
							'cd "$1" && shift && git ls-files -- "$@"',
							"--",
							plan.workspace,
							":(glob)**/yarn.lock",
							":(glob)**/pnpm-lock.yaml",
							":(glob)**/package-lock.json",
						],
						{ quiet: true },
					),
				);
				if (otherLocks || otherSetup) {
					const log = `${INSTALL_LOG.slice(0, -4)}-${basename(plan.workspace)}.log`;
					io.sbx(
						[
							"exec",
							sandbox,
							"sh",
							"-c",
							`export WORKSPACE_DIR="$1"; shift; setsid nohup bash -c "$1" >${log} 2>&1 </dev/null &`,
							"--",
							plan.workspace,
							installScript(otherSetup),
						],
						{ quiet: true },
					);
					io.log(
						`${sandbox}: ${plan.name} installs ${otherLocks} lockfile(s) in the background, log ${log}`,
					);
				}
			}
		}
	}

	if (live) io.log(`${sandbox}: adopting the container's agent already running in terminal ${live.address}`);
	const terminal =
		live?.address ??
		openTab(sandbox, task, input.repo, agentArgs(kind, input.model, io.list(sessionsDir(task, kind, input.repo)).length > 0), io);
	await waitForAgent(io, terminal, sandbox, kind);
	logEvent(io, "up", sandbox);
	io.log(
		`${sandbox}: the container's agent waiting in its tab (terminal ${terminal}); no prompt sent`,
	);
	return { sandbox, terminal };
}

export async function resumeAgent(sandbox: Sandbox, task: string, io: Io): Promise<void> {
	const args = agentArgs(sandbox.kind, undefined, io.list(sessionsDir(task, sandbox.kind, sandbox.workspaces[0])).length > 0);
	await waitForAgent(io, openTab(sandbox.name, task, sandbox.workspaces[0], args, io), sandbox.name, sandbox.kind);
}

function sessionToken(profile: Profile): string | undefined {
	return profile.container.token.startsWith("env:")
		? profile.container.token.slice("env:".length)
		: undefined;
}

function refuseOtherPrivate(io: Io, sandbox: string, name: string): void {
	const seen = io
		.sbx(
			[
				"exec",
				sandbox,
				"gh",
				"api",
				"/user/repos",
				"--paginate",
				"--jq",
				".[] | select(.private) | .full_name",
			],
			{ quiet: true },
		)
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	if (seen.every((repo) => repo.toLowerCase() === name.toLowerCase())) return;
	throw new Error(
		`container.push is auto, so the token may see no private repository other than ${name || "this one"}; it sees ${seen.join(", ")}. Scope the token to ${name || "this repository"} alone, or lower container.push in the profile`,
	);
}

function create(
	input: UpInput,
	sandbox: string,
	profile: Profile,
	h: Kind,
	io: Io,
	task: string,
	forwarded: string[],
): void {
	const artifacts = dirname(task);
	const cache = cacheDir(input.repo, h, io);
	io.mkdir(artifacts);
	io.mkdir(cache);
	const variable = sessionToken(profile);
	const name = keychainName(profile.container.token);
	const bind = ["secret", "set", "github", "--sandbox", sandbox];
	const read = name ? ["--command", keychainRead(name)] : [];
	try {
		io.sbx([...bind, ...read], { quiet: true, input: variable && io.env(variable) });
	} catch (error) {
		io.log(
			`${sandbox}: no GitHub token bound (${(error as Error).message.split("\n")[0]}); git fetch inside will fail until \`${name ? `sbx ${bind.join(" ")} --command '${keychainRead(name)}'` : `printenv ${variable} | sbx ${bind.join(" ")}`}\``,
		);
	}
	const linear =
		profile.container.linear === "none"
			? undefined
			: profile.container.linearServer;
	if (linear) {
		let servers: { name: string; status: string }[] = [];
		try {
			servers = JSON.parse(io.sbx(["mcp", "ls", "--json"], { quiet: true }));
		} catch {}
		if (servers.some((row) => row.name === linear && row.status === "needs-auth"))
			io.log(
				`${sandbox}: Linear server ${linear} needs a login, so the container reads no Linear until the person runs \`sbx mcp auth ${linear}\``,
			);
	}
	const codex = h.codex
		? codexArgs(io.read(`${io.home}/${h.home}/${h.codex.auth}`))
		: undefined;
	const runbooks = [...new Set([...(input.artifacts ? [] : [input.repo]), ...(input.repos ?? [])].map((repo) => `${artifactsDir(repo, io)}/runbook`))]
		.filter((dir) => dir !== `${artifacts}/runbook`);
	for (const dir of runbooks) io.mkdir(dir);
	io.sbx([
		"run",
		"-d",
		...(h.kitImage && !input.image ? [] : ["-t", input.image ?? h.image]),
		...h.sbxFlags,
		"--name",
		sandbox,
		"--clone",
		"--memory",
		input.memory ?? profile.resources.memory,
		"--cpus",
		input.cpus ?? profile.resources.cpus,
		"-e",
		"SSH_AUTH_SOCK_GATEWAY=",
		"-e",
		"CI=true",
		...(input.repos?.length
			? ["-e", `FLEET_REPOSITORIES=${input.repos.length + 1}`]
			: []),
		"-e",
		`FLEET_ARTIFACTS=${artifacts}`,
		"-e",
		`FLEET_CACHE=${cache}`,
		"-e",
		`npm_config_cache=${cache}/npm`,
		...[...h.env, ...forwarded].flatMap((entry) => ["-e", entry]),

		...(h.sessionEnv ? ["-e", `${h.sessionEnv}=${task}/logs/sessions`] : []),
		...h.mixins.flatMap((mixin) => ["--kit", `${input.root}/${mixin}`]),
		...(codex && h.codex
			? [
					"--kit-arg",
					`${h.codex.kit}.codex_account=${codex.account}`,
					"--kit-arg",
					`${h.codex.kit}.codex_sentinel=${codex.sentinel}`,
				]
			: []),
		...(linear ? ["--static-mcp", linear] : []),
		h.agentSpec(input.root),
		input.repo,
		artifacts,
		cache,
		...runbooks,
		...(h.agentArgs.length ? ["--", ...h.agentArgs] : []),
	]);
	if (h.name === "claude") loginCodeRabbit(io, sandbox);
}

const CODERABBIT_KEY = "coderabbit";

function loginCodeRabbit(io: Io, sandbox: string): void {
	let key: string;
	try {
		key = io.capture("sh", ["-c", keychainRead(CODERABBIT_KEY)], { cwd: io.home, env: {} });
	} catch {
		return;
	}
	if (!key) return;
	try {
		io.sbx(["exec", "-i", sandbox, "sh", "-c", 'coderabbit auth login --api-key "$(cat)"'], {
			quiet: true,
			input: key,
			timeoutMs: 60_000,
		});
	} catch (error) {
		io.log(
			`${sandbox}: CodeRabbit CLI not logged in (${(error as Error).message.split("\n")[0]}); a review inside fails until keychain:${CODERABBIT_KEY} holds an Agentic API key and the sandbox may reach cli.coderabbit.ai and api.coderabbit.ai`,
		);
	}
}

export function cacheDir(repo: string, kind: Kind, io: Io): string {
	return `${io.home}/${agentCache(kind.name)}/${basename(repo)}`;
}

function lockfiles(listing: string): number {
	return listing.split("\n").filter((line) => line.trim()).length;
}

export function envFiles(listing: string): string[] {
	return listing
		.split("\n")
		.map((line) => line.trim())
		.filter(
			(line) => line && !line.endsWith("/") && basename(line).startsWith(".env"),
		);
}

function seedEnv(
	io: Io,
	repo: string,
	sandbox: string,
	guestWorkspace?: string,
): void {
	const files = envFiles(
		io.git(
			[
				"ls-files",
				"--others",
				"--ignored",
				"--exclude-standard",
				"--",
				":(glob)**/.env*",
				":(exclude,glob)**/node_modules/**",
			],
			repo,
		),
	);
	if (!files.length) return;

	const workspace =
		guestWorkspace ??
		io.sbx(["exec", sandbox, "sh", "-c", 'printf %s "$WORKSPACE_DIR"'], {
			quiet: true,
		});
	for (const file of files) {
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				'mkdir -p "$(dirname "$1")"',
				"--",
				`${workspace}/${file}`,
			],
			{ quiet: true },
		);
		io.sbx(["cp", `${repo}/${file}`, `${sandbox}:${workspace}/${file}`], {
			quiet: true,
		});
	}
	io.sbx(
		[
			"exec",
			sandbox,
			"sh",
			"-c",
			'cd "$1" && shift && sudo chown "$(id -u):$(id -g)" -- "$@"',
			"--",
			workspace,
			...files,
		],
		{ quiet: true },
	);

	io.log(
		`${sandbox}: copied ${files.length} ignored env file(s) from the host checkout`,
	);
}

function ignoredPaths(listing: string): string[] {
	return listing
		.split("\n")
		.map((line) => line.trim().replace(/\/$/, ""))
		.filter(Boolean);
}

function seedProjectConfig(
	io: Io,
	repo: string,
	sandbox: string,
	dir: string,
	guestWorkspace?: string,
): void {
	const paths = ignoredPaths(
		io.git(
			[
				"ls-files",
				"--others",
				"--ignored",
				"--exclude-standard",
				"--directory",
				"--",
				dir,
			],
			repo,
		),
	);
	if (!paths.length) return;
	const workspace =
		guestWorkspace ??
		io.sbx(["exec", sandbox, "sh", "-c", 'printf %s "$WORKSPACE_DIR"'], {
			quiet: true,
		});
	for (const path of paths) {
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				'mkdir -p "$1"',
				"--",
				`${workspace}/${parentDir(path)}`,
			],
			{ quiet: true },
		);
		io.sbx(
			["cp", `${repo}/${path}`, `${sandbox}:${workspace}/${parentDir(path)}/`],
			{ quiet: true },
		);
	}
	io.log(
		`${sandbox}: copied ${paths.length} ignored path(s) under ${dir} from the host checkout`,
	);
}

function linkSessions(
	io: Io,
	sandbox: string,
	kept: string,
	store: string,
	workspace: string,
): void {
	io.mkdir(kept);
	io.sbx(
		[
			"exec",
			sandbox,
			"sh",
			"-c",
			'mkdir -p "$(dirname "$2")" && rm -rf "$2" && ln -sfn "$1" "$2"',
			"--",
			kept,
			`${store}/${claudeProject(workspace)}`,
		],
		{ quiet: true },
	);
}

export function cacheStore(path: string): string {
	return path.replace(/^\.\//, "").replace(/\//g, "-");
}

function cachePaths(repo: string, io: Io): string[] {
	const declared = [
		[`${repo}/turbo.json`, ".turbo/cache"],
		[`${repo}/nx.json`, ".nx/cache"],
	];

	return declared
		.filter(([config]) => io.read(config) !== undefined)
		.map(([, path]) => path);
}

function seedCache(io: Io, repo: string, sandbox: string, kind: Kind): void {
	const cache = cacheDir(repo, kind, io);
	const listed = io.read(`${cache}/paths`);
	const paths = listed
		? listed
				.split("\n")
				.map((line) => line.trim())
				.filter(Boolean)
		: cachePaths(repo, io);
	if (!paths.length) return;
	if (!listed) io.write(`${cache}/paths`, `${paths.join("\n")}\n`);

	const workspace = io.sbx(
		["exec", sandbox, "sh", "-c", 'printf %s "$WORKSPACE_DIR"'],
		{ quiet: true },
	);
	for (const path of paths) {
		const store = `${cache}/${cacheStore(path)}`;
		io.mkdir(store);
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				'mkdir -p "$(dirname "$2")" && rm -rf "$2" && ln -sfn "$1" "$2"',
				"--",
				store,
				`${workspace}/${path}`,
			],
			{ quiet: true },
		);
	}

	io.log(`${sandbox}: ${paths.join(", ")} now live in ${cache}`);
}

function seedSubmodules(
	io: Io,
	repo: string,
	sandbox: string,
	guestWorkspace?: string,
): void {
	const modules = submodulePaths(io.git(["submodule", "status"], repo));
	if (!modules.length) return;
	const workspace =
		guestWorkspace ??
		io.sbx(["exec", sandbox, "sh", "-c", 'printf %s "$WORKSPACE_DIR"'], {
			quiet: true,
		});
	const gitDir = io.sbx(
		["exec", sandbox, "git", "-C", workspace, "rev-parse", "--absolute-git-dir"],
		{ quiet: true },
	);
	for (const module of modules) {
		io.log(`${sandbox}: copying submodule ${module}`);
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				'mkdir -p "$1" "$2"',
				"--",
				`${workspace}/${parentDir(module)}`,
				`${gitDir}/modules/${parentDir(module)}`,
			],
			{ quiet: true },
		);
		io.sbx(
			["cp", `${repo}/${module}`, `${sandbox}:${workspace}/${parentDir(module)}/`],
			{ quiet: true },
		);
		io.sbx(
			[
				"cp",
				`${repo}/.git/modules/${module}`,
				`${sandbox}:${gitDir}/modules/${parentDir(module)}/`,
			],
			{ quiet: true },
		);
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				'sudo chown -R agent:agent "$1" "$2" && rm -rf "$1/node_modules"',
				"--",
				`${workspace}/${module}`,
				gitdirOf(gitDir, module),
			],
			{ quiet: true },
		);
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				'printf "gitdir: %s\\n" "$1" > "$2/.git" && git config --file "$1/config" core.worktree "$2"',
				"--",
				gitdirOf(gitDir, module),
				`${workspace}/${module}`,
			],
			{ quiet: true },
		);
		io.sbx(
			[
				"exec",
				sandbox,
				"sh",
				"-c",
				`cd "$1" && git submodule init "$2" || exit 1
changes="$(git -C "$2" status --porcelain)" || exit 1
[ -z "$changes" ] || { echo "submodule $2 has local changes; refusing to overwrite them" >&2; exit 1; }
git submodule update --no-fetch --checkout -- "$2" || { echo "submodule $2 cannot check out its recorded commit" >&2; exit 1; }`,
				"--",
				workspace,
				module,
			],
			{ quiet: true },
		);
	}
}

async function waitForAgent(
	io: Io,
	terminal: string,
	sandbox: string,
	kind: Kind,
): Promise<void> {
	const started = io.now().getTime();
	let probeError: unknown;
	while (io.now().getTime() - started < DETECT_TIMEOUT_MS) {
		const { state, status } = io.hc<{ state?: string; status?: { state?: string } | null }>(["get", terminal]);
		if (state === "finished")
			throw new Error(`${sandbox}: the container's agent exited in terminal ${terminal}:\n${io.hcText(["read", terminal, "--lines", "20"])}`);
		if (KNOWN_STATUS.has(status?.state ?? "")) {
			let runs = false;
			try {
				runs = agentRuns(io, sandbox, kind);
			} catch (error) {
				probeError = error;
			}
			if (runs) {
				if (kind.name !== "pi" && io.hcText(["read", terminal, "--lines", "40"]).includes("Not logged in"))
					throw new Error(
						`${sandbox}: the container's agent is not logged in, so it cannot take a prompt; check ${CLI} account and that the forwarder answers on localhost, docs/setup/05-models-and-network.md, then bring the container up again`,
					);
				return;
			}
		}
		await io.sleep(2000);
	}
	throw new Error(
		`the container's agent did not become ready in terminal ${terminal} within ${DETECT_TIMEOUT_MS / 1000}s; read it with hc read ${terminal}${probeError ? `; process probe: ${String(probeError)}` : ""}`,
	);
}

function agentRuns(io: Io, sandbox: string, kind: Kind): boolean {
	if (kind.name !== "pi") {
		io.sbx(["exec", sandbox, "pgrep", "-x", kind.name], { quiet: true });
		return true;
	}
	const tty = io.sbx(
		[
			"exec",
			sandbox,
			"sh",
			"-c",
			'stty -F "$(readlink /proc/$(pgrep -xo pi)/fd/0)" -a',
		],
		{ quiet: true },
	);
	return tty.includes("-icanon") && tty.includes("-icrnl");
}
