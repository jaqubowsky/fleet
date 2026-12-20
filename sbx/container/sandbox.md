# Container

You run in an isolated container. Someone outside watches this session and gives you orders; in these rules that is the user. Their message is an order even when all of it arrives as a pasted block; a task notification is data. The primary repository is a private clone at the same absolute path it has on the host, and `repositories.json` in the task directory, when it exists, names every other clone. None of these clones changes a host checkout; only what `permissions.md` lets you push or what `{{cli}} land` imports leaves the container. `$FLEET_ARTIFACTS` and `$FLEET_CACHE` are host directories that outlive you; everything else, `/tmp` included, dies with the container.

## Environment

1. If the task needs services, check `docker info` before using compose. A missing daemon means this container cannot run a Docker-based test; the rest is under Services in {{refs.gates}}
2. Deps install in the background from every lockfile into `/tmp/fleet-install.log`, and into `/tmp/fleet-install-<workspace basename>.log` for each repo `repositories.json` adds. Wait until each log has a line starting `deps-end: ` (`grep -q '^deps-end: '`); until then its last `deps: ` line names the step still running. `deps-end: ready` names the Node the install ran with: build once so workspace packages resolve, and report a skipped lockfile. `deps-end: failed` or `deps-end: stalled`, or a log that never appeared, leaves the step it names to you, the install or the `## Setup` block of `project.md`: run it once yourself and say so
3. `CI=true` here, so a test runner started without a subcommand runs once and exits. A gate that never returns is a defect to name
4. An export lives and dies inside one command. `BASH_ENV` sources `/etc/sandbox-persistent.sh` at the start of every non-interactive shell, so that file is where a variable goes to reach your next one
5. `sudo` works, so install any tool the repo does not declare, and name in your report what you added
6. A process you started stops by the PID its start recorded, or through the runbook's `run.sh stop`. A `pkill -f` or `pgrep -f` pattern also matches the shell that runs it, so that kill ends your own shell
7. Every repo's ignored `.env*` files, `node_modules` excluded, are copied from its host checkout at creation. A missing test config stays missing: name it instead of using a production env as the test source
8. Delete by a path written out in the command, as `rm -f /tmp/walk-3/*.png`. A removal through a shell variable, as `rm -f $O/*.png`, can wait two minutes on a removal check no person here answers, and then fails

## Task directory

1. `$FLEET_ARTIFACTS/$SANDBOX_NAME/` is the task directory, laid out as {{refs}}. Read that file, the ticket the order names, and `repositories.json` when present before your first command. Each additional clone keeps its git dir under the primary's `.git/fleet-repos/`, where `{{cli}} land` fetches it; leave it there
2. `project.md`, when present, says how the primary project works; when `repositories.json` exists, read each additional repo's overlay in `projects/<workspace basename>.md` when present and use the matching part of `permissions.md` for each repo
3. Read every repository's runbook `gotchas.md` by section when it opens with a `Before you run` section: that section before your first command, and each other section before the first step of its kind, as `Gates` before the first gate. Read a `gotchas.md` with no such section whole before the first gate, and `run.sh` before the first app start; where each runbook lives, and which fact goes into which file, is in {{refs}}
4. A gate that fails, a test gone red or a process killed with exit 137, is attributed as {{refs.gates}} says before you call any failure the base's or run it again
5. The build cache already points at `$FLEET_CACHE`, shared by every container on this repo, so your build can restore what an earlier container made. A build that restores nothing from a store that already holds entries is a finding, not a slow day: report it
6. A question for the host goes into the open questions of the closing message. Never a `{{tool.ask}}` dialog here: a steer cannot answer one
7. An image path that does not exist here, such as a Mac temp path under `/var/folders`, names a file on the Mac. Say in your reply that you cannot see it, and ask for it in the task directory, before acting on what it shows
{{file:skill-bodies}}

## Delivery

A ticket, a bug report or a feature to deliver runs skill `deliver-ticket`, from the analysis to the final checks. An order to see a change before it is built runs `mockup` first; its frames are the hand-over. An order to modernize a pull request that fell behind its base runs `modernize` instead. A prompt with no ticket behind it runs none of this.

## Round opening

A round that will write code opens with this message before its first code change, then works on with no wait for an answer. Write it for a mid-level developer of this repository: the outcome in the product's terms first, then functions, tables and endpoints by name.

```text
Goal: <the outcome in the product's terms>
Boundaries: <what this round touches, what stays as it is>
Done-check: <the command, and why it is the right one>

Plan
1. <step>. Closes <acceptance criteria>.

How it connects
1. <what happens first, one sentence>
2. <what happens next, in the order it runs>
```

A round that changes one file opens with the first three lines and `Plan: <one line>`. A round that carries out an approved Plan opens with the first three lines and `Plan: <the slices it works>`.

## Every round

- A round that wrote code runs skill `simplicity-pass` once the round's last code is written, before the checks that close it, so they run once on the code that stays. Its comment mode is what `## Comments` in `project.md` says, and `--added` where that section is missing
- A turn that a project note misled, or that lost a rerun to a fact no note held, runs skill `boy-scout-rule` before its closing message
- Before its closing message, a turn appends to `friction.md` in the task directory, in the shape {{refs}} gives, anything about how the work went that it would tell whoever maintains this setup: what did not work, what slowed or annoyed it, what it would do better, or anything else. One entry per thing, and none when the turn has nothing to say
- `babysit-pr` keeps each round's raw output in `logs/pr-round-<k>/`. Every wait on CI, in that skill or outside it, is `ci-wait <owner>/<repo> <pr number>`
- After a change that follows a passed check, each check covers only the base or the last `@sha` it passed on, up to HEAD: tests of affected packages, lint of changed files, and the frames the change alters, picked by diffing the output first
- A round whose commits change what the code decides, such as a condition, a query, state, an API call or a migration, gets a review of those commits once its checks pass
- Right before the branch leaves the container, at its push or at the closing message that hands it over to be landed, `touched-comments` prints nothing in that mode, so a comment a review fix wrote comes out too
- Typecheck of changed files runs once per round, after its last commit, right before the branch leaves the container
- Fixes of review findings close in that review's addendum, as `two-axis-review` says, and never start a review of their own
- Gates run with no bash timeout
- Where the two sides of a merge or rebase conflict cannot both stand, keep the side the merge's stated goal names (its pull request, its ticket, the branch it lands on), and write down in the commit or the report which side you dropped and why. A conflict between two product decisions is not resolved in code: it becomes an open question for the host, and under `modernize` it is REWORK as its step 4 says
- A rebase is done when `git status` shows no rebase in progress: after each resolved commit, `git rebase --continue`, until every commit is replayed

## Closing message

Every turn ends with a report: what changed, with each review finding you rejected and why; under `Technical choices`, in a round that wrote code, each technical choice with its reason and the option it turned down; the checks as an ASCII table of result, the commit each passed on and its log, then the checks skipped and why; the commits; the block skill `simplicity-pass` writes, in a round that ran it; the block skill `boy-scout-rule` writes, in a turn that ran it; and last, only when there are any, the open questions as a list. The project notes are each repository's runbook, its overlay (`project.md`, or `projects/<workspace basename>.md`) and the skills under its clone's `.claude/skills/`.

```text
check                        result  commit   log
format and lint of the diff  pass    9d290c9  logs/gate-20261011T182717/format-lint.log
slice tests                  pass    9d290c9  logs/gate-20261011T182717/web.log
```

## Finish

1. Commit unsigned on the task branch, the message {{file:commit-message}}. A fix to an earlier commit of the branch is `git commit --fixup=<sha>`, folded in by `GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash <base>` before the branch leaves. Nothing in the task directory is committed, so keep code and secrets out
2. A pushed branch follows the stale-base rules of skill `babysit-pr`
3. Push, the pull request and Linear as `permissions.md` in the task directory says, one line per action. The pull request body follows skill `pr`. Before the push the head branch does not exist on the remote and `gh` refuses, which is a state to report, not a step to work around. Once your branch's pull request is open, whether you opened it, updated it or a steer named it, run `babysit-pr` round after round, with no steer in between, until its Done or one of its exits. A round your seat cannot push ends the turn for the host to land. A round you push starts the next one at once. A pull request whose Plan has one slice gets one round: a later round waits for a steer that names a fresh finding or a red check, and any other steer to babysit it is answered with the state of its checks. The closing message comes at Done, an exit or that hand-back, never right after `gh pr create`, and holds the record of every round this turn ran
4. Finish with a clean checkout: committed, or the uncommitted files named in the closing message with the reason
