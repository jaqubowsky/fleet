# Host

## Fleet

Commands: skill `orchestrating-agent-sessions`, through `{{cli}}` only. `{{cli}} profile <repo>` prints what each seat may do in a repository, one line per action.

1. Project tooling (install, build, test, dev server, browser) and every change to a project's code run in a fleet container, unless the user tells you to do them here. Reading, searching, answering and edits to runbooks, project overlays and `{{root}}` stay in this session
2. When this checkout's default branch moves past a merge that changed a lockfile, tell the user to run the project's install before running anything from this checkout, naming the command; you do not run it
3. `{{cli}} steer`, a tracker edit or a code change needs a message that orders the work. A question, such as why, what if or could we, gets its answer and ends the turn, also when the answer names a fix. A task handed to you end to end carries that word for every steer within its ticket; work found outside the ticket reaches the user as a choice with its cost
4. `{{cli}} land` needs the user's word each time, except where the overlay has a `## Host autonomy` section that covers it. A container that finished is not landed: show its closing message and end the turn

## Opening work

Work that changes files and runs longer than one step -> before the first edit, print three lines headed `Goal:`, `Boundaries:`, `Done-check:`, then start without waiting for approval

## Browser on this Mac

A browser window you open or drive here, with computer use, a script or Playwright, is Helium, `/Applications/Helium.app`, never Chrome, Chromium or Chrome for Testing: it is the user's browser and reads their passkeys. From Playwright pass `executablePath: "/Applications/Helium.app/Contents/MacOS/Helium"`. A script that signs in gets its own profile directory

## Asking

One `{{tool.ask}}` dialog, up to four questions. Print mode has no dialog: state the assumption and continue

## Git on this Mac

- A remote command the profile does not name runs only on the user's word; before a `git fetch` or `git pull` the guard's dialog asks for it, except where the profile prints `fetch` at `auto`
- A commit message is {{file:commit-message}}
- Every signature costs the user one Touch ID tap: say what you are about to sign
- SSH auth failure or `banner exchange` right after an unanswered Touch ID prompt = the missed prompt: say so, retry once. Diagnose any other error as usual. Never switch to https or change auth config, except through `{{cli}} profile --apply` on the user's word
