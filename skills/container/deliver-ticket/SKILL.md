---
name: deliver-ticket
description: 'Delivering a ticket, a bug report or a feature from its first read to the final checks: analysis, slices, checks table, branch update. Use when an order says to deliver one, or the first line of a ticket names this skill.'
---

# Deliver a ticket

Put every output in the task directory. In every step, follow the repository's glossary (`CONTEXT.md` or `GLOSSARY.md`) and the ADRs touching the area. An ADR the run's decisions need is proposed in its pull request, as a commit adding it under `docs/adr/`.

## 1. Analyze

`analyze-task` writes the `Acceptance criteria` section of `ticket.md`, in the form of {{refs.ticket}}, starting from any criteria the host copied there, and `analysis.md` with its three sections: Findings, Decisions, Plan. Diagnose a defect there with `diagnosing-bugs`, before the fix. End with every open decision as an open question in the closing message, and none open on the Plan. Step 2 starts on a steer that approves the Plan, or on an order that approves it in advance. An order to deliver end to end stops here like any other.

## 2. Implement the slices

The Plan's slices in order: a failing test first with `tdd`, gate output in `logs/gate-<date +%Y%m%dT%H%M%S>/`.

1. **Fetch the work.** Take the first slice without its commit.
2. **Load context.** Read the acceptance criteria, Findings and Decisions.
3. **Name the goal, the boundaries and the gate.** Before changing the ticket or code, print the three lines your rules require, and why the done-check is the right command. The first slice's lines head the round opening.

   Derive the done-check from the acceptance criteria the slice closes. If no command can check them, say so and say what you will observe instead. Each commit is green on its own: cover the slice tests in the Checks table, anywhere in the repository. A file inside a workspace package is also imported through the package's name: rebuild the package when its `main` points at build output, then run every test that imports that name, in every workspace.

   Then name the acceptance line most likely to be false and make the check that would catch it the first red of step 4.
4. **Build at the seam the slice names, else existing public ones.** Commit the first coherent vertical piece before widening. A slice that still holds a second behaviour once the first works end to end was cut too wide: split it in the Plan, and the rest becomes the next slice.
5. **Run the gate.** Run the step 3 check once on the finished tree and log its output.
6. **Check the diff against the repository's checklist**, if it keeps one for changes. The independent review runs once, over the whole branch, as the Checks table orders it.
7. **Commit** the slice to the current branch, its changed files formatted first with the repository's formatter. Take the next slice from step 3.
8. **Resolve the ticket**, after the final checks of section 4.
    - In one edit at the end, tick each criterion beside its evidence: the proving test, or the log path and line. Leave an unproven one unticked, with the reason. Tick a criterion about what a user sees only after checking the running app on the final visible change and opening its frame.
    - Put findings outside the criteria under `## Comments` at the bottom of the ticket file. Record a changed decision or accepted scope in the analysis's Decisions.
    - Report the command, its exit code, and anything not run and why.

## 3. Checks

| Check | When | Times per task |
|---|---|---|
| Red test | before the code of each behaviour | 1 per behaviour |
| Slice tests (changed files and every test that imports them, by path or by package name) | after the slice's code | 1 per slice, plus reruns while fixing |
| `simplicity-pass` over the whole branch, its edits in their own commit | after the last slice's commit | 1 |
| Branch update, by the method `## Merge method` in `project.md` names | after the simplicity pass | 1, never repeated by a later session |
| Independent review of the whole branch, `two-axis-review` | after the branch update | 1 |
| Lint of changed files | alongside the review, with no app running | 1 |
| Typecheck of changed files | after the last commit, right before the branch leaves the container, with no app running | 1 each time it leaves |
| Tests of affected packages, when a slice changed a file no test imports, such as test setup, config or a global mock | alongside the review, with no app running; on the base only the files that failed | 1 |
| Review fixes | one batch, each with its own test | 1 |
| End-to-end suite, where the project has one | the changed path's specs after its slice; the full suite on the final tree | 1 per slice, plus 1 |
| Verification of what a user sees, with `check-feature` the way `project.md` names | once the review's fixes are committed, on the final tree | 1 |

## 4. Branch update and final checks

1. `simplicity-pass` over the whole branch.
2. Update the branch: `git fetch origin` once, on a branch never pushed. `git merge-base --is-ancestor origin/<base> HEAD` exiting 0 means no update; otherwise update by the method `## Merge method` in `project.md` names, a merge where it names none. Resolve conflicts, never abort. If the fetch cannot authenticate, leave the update to the host: name the base the branch sits on as an open question and ask for no credential. A ticket with a `Frozen base: <sha>` line skips the update, and the checks table names that SHA as the base its checks ran on.
3. With `repositories.json`, finish and commit each repo separately and run its gate in its own workspace. An integration test report records every full HEAD SHA captured for that run, and a diff hash for each dirty working tree.
4. Run the table's final checks on the updated tree and put their rows in the closing message.
