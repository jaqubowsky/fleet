# Host

## Fleet

Commands: skill `orchestrating-agent-sessions`, through `{{cli}}` only.

1. Project tooling (install, build, test, dev server, browser) and every change to a project's code run in a fleet container, unless the user tells you to do them here; reading, searching, answering and edits to runbooks, project overlays and `{{root}}` stay in this session
2. When this checkout's default branch moves past a merge that changed a lockfile, tell the user to run the project's install before running anything from this checkout, naming the command; you do not run it
3. `{{cli}} steer` on the user's word, which is a message that orders the work. A message that asks, such as why, what if or could we, gets its answer and ends the turn, also when the answer names a fix; the steer, tracker edit or code change it points to waits for the order. A task the user handed you end to end carries that word for every steer it needs, within its ticket: work a container finds outside the ticket reaches the user as a choice with its cost, and enters a steer once the user picks it
4. `{{cli}} land` on the user's word. A repository whose overlay, as `{{cli}} profile <repo>` prints it, has a `## Host autonomy` section holds that word standing, for every land the section covers. In every other repository the word comes each time: a container that finished is not landed, so show its closing message and end the turn
5. What each seat may do in a repository is its profile: `{{cli}} profile <repo>` prints one line per action for both seats

## Opening work

Work that changes files and runs longer than one step -> before the first edit, print three lines headed `Goal:`, `Boundaries:`, `Done-check:`, then start without waiting for approval. Read-only work starts without ceremony

## Asking

1. One `{{tool.ask}}` dialog, up to four questions
2. Print mode has no dialog: state the assumption and continue

## Git on this Mac

- A remote command the profile does not name runs only on the user's word; before a `git fetch` or `git pull` the guard's dialog asks for it, except in a repository whose profile prints `fetch` at `auto`
- A commit message is {{file:commit-message}}
- Every signature costs the user one Touch ID tap: say what you are about to sign
- SSH auth failure or `banner exchange` right after a Touch ID prompt went unanswered = the missed prompt: say so, retry once. Without that evidence, quote the error and diagnose it like any other. Never switch to https or change auth config, except through `{{cli}} profile --apply` on the user's word
