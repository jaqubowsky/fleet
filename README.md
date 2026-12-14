# fleet

Give your coding agent a list of issues and get pull requests back. fleet runs each issue in its own sandbox with its own agent, all at once, and asks you only when a decision is yours.

You only talk to one agent, the host, on your Mac. It starts a sandbox per issue, keeps an eye on all of them and checks the finished work before anything lands. Questions it can't answer come to you. Every command any agent runs passes a tested guard first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/before-after-dark.svg">
  <img alt="Without fleet you watch three terminals, each waiting on you. With fleet you talk to one host agent, and it runs the three sandboxes." src="docs/before-after.svg">
</picture>

![license: MIT](https://img.shields.io/badge/license-MIT-3b82c4)
![macOS: Apple Silicon](https://img.shields.io/badge/macOS-Apple%20Silicon-6b7280)
![works with: Claude Code](https://img.shields.io/badge/works%20with-Claude%20Code-c0714c)
![works with: pi](https://img.shields.io/badge/works%20with-pi-2f8a57)

## How it works

<table>
<tr>
<td width="50%" valign="top">
<h4><code>1</code> You say what to ship</h4>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/step-1-dark.svg">
  <img alt="You tell the host agent: ship 12, 14 and 15" src="docs/step-1.svg" width="100%">
</picture>
<p>You talk to one agent on your Mac, the host. Say it in plain words, give it Linear issues, or hand it a markdown file.</p>
<p><code>you › ship #12, #14, #15</code></p>
</td>
<td width="50%" valign="top">
<h4><code>2</code> Each issue gets a sandbox</h4>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/step-2-dark.svg">
  <img alt="The host starts three sandboxes, one per issue" src="docs/step-2.svg" width="100%">
</picture>
<p>Each sandbox is a private copy of the repo with its own agent. Sandboxes run side by side and can't touch each other or your checkout.</p>
<p><code>fleet up web-12 --repo ~/code/app</code></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<h4><code>3</code> It asks only when it has to</h4>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/step-3-dark.svg">
  <img alt="Sandbox 14 asks which API to use; you answer v2" src="docs/step-3.svg" width="100%">
</picture>
<p>The agents answer whatever the code or the tracker can answer. Everything else reaches you as one short question.</p>
<p><code>[fleet] claude-app-web-14: working -> blocked</code><br><code>attention: which API, v1 or v2?</code></p>
</td>
<td width="50%" valign="top">
<h4><code>4</code> Pull requests come back</h4>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/step-4-dark.svg">
  <img alt="Three pull requests, each with tests passed and review done" src="docs/step-4.svg" width="100%">
</picture>
<p>Each one is tested and reviewed, and tried in the running app when it changes what users see. It lands when you say so, and the repository's profile decides who opens the pull request.</p>
<p><code>fleet land claude-app-web-12 --push</code></p>
</td>
</tr>
</table>

## Quickstart

You need a Mac with Apple Silicon and zsh, [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/), [Herdr app](https://herdr.dev), Node, Claude Code and pi, and a Claude plan and a model provider for pi (setup step 1 matches the models to what you have).

```bash
git clone https://github.com/jaqubowsky/fleet ~/fleet
cd ~/fleet && claude
```

Then tell your agent: **"read SETUP.md and set me up"**. It checks what you have, asks what it can't know, and ends by starting and stopping one test sandbox.

After setup you work from [Herdr app](https://herdr.dev) in its `fleet` layout: open a tab in your repository and run plain `claude` or `pi`. The host only wakes for the sandboxes its own session started or steered.

Rather do it by hand? Follow the same steps yourself: [`SETUP.md`](SETUP.md) lists them, one file each.

## Inside one sandbox

Every sandbox agent follows the same run. It works out the task, cuts it into small tickets and builds each one test first, committing only after the checks pass.

Then a second agent reviews the change whenever it reaches beyond its own feature. It never saw the implementation, so it reads the diff the way a stranger would, for bugs and for code quality. When the change is something users see, the sandbox opens the running app in a real browser and takes one screenshot per acceptance criterion. It records a video walkthrough when you ask for one.

Once the pull request is open, the sandbox babysits it without being told. It answers review comments and fixes red checks, round after round, until the pull request is ready. A pull request from a one-slice plan gets one round.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/sandbox-to-host-dark.svg">
  <img alt="The sandbox analyzes, cuts tickets, writes tests and code per ticket, gets a review from a fresh agent and checks the running app. It hands the host screenshots, a summary and the diff; the host reads those, not the chat." src="docs/sandbox-to-host.svg">
</picture>

## You don't watch terminals

The host sleeps until a sandbox needs something, then wakes up with what changed.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/host-watch-dark.svg">
  <img alt="The host wakes when a sandbox finishes, asks a question, stalls or hits the usage limit, and handles each" src="docs/host-watch.svg">
</picture>

## Every command passes a guard

Every tool call an agent makes goes through a policy first. This is what an agent gets back when it tries to rewrite history:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/guard-refusal-dark.svg">
  <img alt="An agent runs git push --force origin main and the guard stops it: a force, delete or mirror push rewrites what other people already hold" src="docs/guard-refusal.svg">
</picture>

| Stopped | Example |
| --- | --- |
| Rewriting shared history | `git push --force`, delete and mirror pushes |
| Reading secrets | SSH keys, the keychain, `op read`, `gh auth token` |
| Changing its own rules | writes to `~/.claude` and `~/.pi` |
| Deleting your work | `rm -rf` on home and project folders |
| Acting on GitHub for you | merging a PR in another repository |

## Commands

The host agent runs these for you. Each one is listed with what it changes, so nothing happens that you can't look up.

| Command | What it does | What it changes |
| --- | --- | --- |
| `./sync.sh` | shows what `--apply` would change for each agent whose CLI is on `PATH`, and names the backup archive it would write | nothing |
| `./sync.sh --apply` | installs the harness for each agent whose CLI is on `PATH` and builds its sandbox image | first packs every file it will change into `~/.fleet/backups/<UTC timestamp>.tar.gz`; replaces `~/.claude/{rules,refs,skills,agents}` and `~/.pi/{skills,agent/refs,agent/agents,agent/themes}` of the agents it sets up; writes keys into `~/.claude/settings.json` and links the guard hook into `~/.claude/hooks` with claude; links `fleet` and a `gh` wrapper into `~/.local/bin`, and the `fleet` layout and its mods into `~/.config/herdr-app` |
| `fleet up <label> --repo <path>` | starts a sandbox for a task, its agent waiting in a Herdr app tab | creates a sandbox with a private clone and your repository's ignored `.env` files; stores the profile's GitHub token as an sbx secret; adds a task folder under `~/.fleet/tasks/` |
| `fleet stop <sandbox>` | stops the sandbox, keeping its files | ends guest processes and closes its tab; `fleet ls` and the watch show `stopped` |
| `fleet start <sandbox>` | opens a new tab with the last saved session when one exists | starts the sandbox and agent; sends no prompt |
| `fleet steer <sandbox> "<text>"` | sends the sandbox agent its next instruction | nothing outside the sandbox |
| `fleet watch` | wakes the host when a sandbox settles, with its closing message | nothing |
| `fleet ls`, `fleet peek <sandbox>` | list the sandboxes, show what one is doing | nothing |
| `fleet patch <sandbox>` | print the sandbox's changes as one patch; the Changes panel reads it | nothing |
| `fleet overlap [--repo <path>]` | lists the files two or more running sandboxes of one repository change, and the new files they add in one directory under the same leading number (a migration, an ADR) | nothing |
| `fleet artifacts` | list task folders | nothing |
| `fleet exec <sandbox> -- <command>` | runs a command inside a sandbox | whatever that command changes there |
| `fleet copy <src> <dst>` | copies a file in or out of a sandbox | the destination file |
| `fleet land <sandbox> [--push] [--force]` | brings the finished branch home | moves your local branch; signs commits per profile, which changes their SHAs; `--push` pushes to GitHub; `--force` takes a branch the sandbox rebased and pushes it with a lease on what GitHub held |
| `fleet down <sandbox> [--force]` | closes the sandbox, keeping its task folder | removes the sandbox; refuses unlanded work, which `--force` throws away |
| `fleet profile [<repo>] [--apply]` | shows who may push, open and merge pull requests, per repository | with `--apply`: the checkout's git config (signing, HTTPS origin, credential helper) and its Linear MCP registration. Every host session start runs this on its own checkout |
| `fleet tokens [set <name>]` | lists the GitHub tokens the profiles name and marks the ones missing from the macOS keychain; `set` asks for one and stores it | with `set`: one keychain item under `fleet-gh`. Run it yourself; the guard refuses it to agents |
| `fleet account [set <name>\|use <name> [<sandbox>...]\|serve]` | lists which Claude account each container bills; `set` stores an account's `claude setup-token`; `use` switches the default, or the named sandboxes, from their next request; `serve` is the forwarder launchd runs | with `set`: one keychain item under `fleet-claude`; with `use`: `~/.fleet/claude-accounts.json`. Run `set` yourself; the guard refuses it to agents |
| `fleet build [--pi\|--claude] [--tag <variant>]` | rebuilds a sandbox image, or builds a variant beside it | the local sbx image; with `--tag`, a `my-<agent>:<variant>` image and its own stamp, leaving `v1` alone |
| `fleet bench run --image <tag> --tasks <id,...>` | reruns frozen past tickets from `~/.fleet/bench/tasks` under a variant image, as `docs/adr/017-internal-benchmark.md` describes | one stopped sandbox per task and rep, and its result folder under `~/.fleet/bench/runs/`; prints the `fleet down --force` list for you |
| `fleet eval run --variant <root> --cases <id,...>` and `fleet eval compare <a> <b>` | runs one rule's decision-point cases from `~/.fleet/bench/evals/cases` as fresh read-only `claude -p` turns under a committed harness checkout, then compares two variants' pass counts, as `docs/adr/018-micro-evals.md` describes | the variant's rules in `~/.fleet/bench/evals/config` and a result folder per case under `~/.fleet/bench/evals/runs/` |
| `fleet init <repo>` | lays out `AGENTS.md` and `spec/vision.md` | adds those files to the repository, never overwriting one |
| `fleet render` | renders one seat's files | the seat's home, or `--out <dir>` |

`fleet --help` lists every flag.

In the `fleet` layout, the Agents pane shows a **PR #n** pill in a container's row once its agent opened a pull request, and a click opens it on GitHub. Stopped containers stay listed there under Stopped. The tab bar's **Changes** button turns that tab's work area into what the container changed, read-only, the way GitHub's Files changed view does: a file tree with a filter, and each file as a card with its coloured diff. It stays on that tab only. In any other tab it shows the local checkout's changes. Changes compare the working tree to the merge base of HEAD and the container's origin base branch, so rebasing does not include unrelated upstream changes. No fetch runs while viewing. A task with several repositories shows them in one tree, each path under its repository's name. New untracked files are included; ignored files are excluded. A stopped container is not read and not started. Files larger than 4 MiB show only their name, and a diff over 400 lines waits for a click.

Use `fleet stop` to release a sandbox's resources without deleting its work. `fleet start` restores the saved conversation in a new tab, not an interrupted tool call or app server. `fleet ls`, `fleet peek` and the watch leave stopped sandboxes asleep; steer and exec require a start first. Raw `sbx exec` starts a stopped sandbox, even for a read.

## Also in the box

- **Several repositories in one task.** Repeat `--repo`, and one `land` brings all of them home.
- **Permissions per repository.** `fleet profile` shows who may push, open and merge pull requests, for the host and for the sandbox.
- **Cost per task.** `fleet ls` shows what each sandbox has spent so far.
- **A record of every task.** Plan, review and logs stay in a task folder after the sandbox is gone.
- **Session retrospectives.** `audit-harness` reads a selected session, defaults to the current one, and proposes the smallest environment changes for observed friction and mistakes. Each proposal includes evidence, cost and the eval case or ticket count that would settle it, since a new rule is a hypothesis until a run shows the behaviour change; nothing is edited. It starts from the `friction.md` entries containers wrote in their task directories about how the work went, in their own words, each checked against its transcript.
- **Your phone as a remote.** Drive pi sessions from your phone over Tailscale, set up as [extensions/pi-remote](extensions/pi-remote/README.md) describes.

## Trust model

Sandboxes never hold your SSH or signing key, and their GitHub token reaches them only through the sandbox proxy. The host agent on your Mac gets a repository's token from the keychain only for the `gh` command that needs it. A repository's ignored `.env` files are copied into its sandbox. Three things never happen without you:

- a `git push` that forces, deletes or mirrors, from any seat; the host's one forced push is `fleet land --push --force`, whose lease on what GitHub held stops it when someone else pushed in between;
- a pull request opened or merged where the repository's profile doesn't give the host `auto`, since the guard refuses it;
- a push or a signature with your key, since the key waits for your Touch ID on the Mac.

The guard matches patterns and doesn't understand the shell, so `eval` gets past it. A repository's own `.claude/settings.json` can also switch off user hooks. It stops mistakes. Someone who has read the rules can get around it.

## Make it yours

Rules, skills and the guard are written once in this repo and rendered for both Claude Code and pi. To add a skill, drop a `SKILL.md` into `skills/shared`, `skills/host` or `skills/container` and run sync. It reaches each agent sync sets up, on your Mac, in the sandboxes or both. Edit or delete the bundled skills the same way. Keep them in the repo, because sync replaces `~/.claude/skills` on every run.

## This is my setup

> It is opinionated and built around how I work. Fork it and let your agent bend it to yours.

## License and warranty

[MIT](LICENSE). The software comes as is, without warranty of any kind, and the authors are not liable for anything it does.

fleet runs AI agents that execute commands on your Mac and in sandboxes, with your GitHub tokens and, where a repository's profile allows, your permission to push and merge. The guard stops known mistakes, not every one (see the trust model above). Read `fleet profile` for each repository before its first task, scope every token to what that repository needs, and keep your own backups.

Third-party code and its licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
