---
name: orchestrating-agent-sessions
description: 'Fleet containers: put one up, steer it, read its task directory, land its branch, close it. Use when the user asks to run work in an sbx sandbox with an agent in a Herdr app tab, asks what a running task is up to, or when a `[fleet]` line or a refusal from `{{cli}}` needs reading.'
---

# Fleet containers

Each task has one container with a private clone per `--repo`. Its task directory, `~/.fleet/tasks/<primary repo>/<sandbox>/`, is laid out as {{refs}}. Each repository's runbook is `~/.fleet/tasks/<repo>/runbook`.

`{{cli}} --help` lists commands and flags; output and refusals name the next step. Beyond that:

- `{{cli}} start` restores the saved conversation, not an interrupted tool call or app server.
- Inspect with `{{cli}} ls` or `{{cli}} peek`. Raw `sbx exec` starts a stopped container.
- Only the user runs `{{cli}} down --force`.
- If `{{cli}} ls` shows `running` and `gone`, an agent may still run without its tab. Ask the user before `{{cli}} start`.
- After a container's branch is landed, bring home a second one with `git -C <repo> fetch sandbox-<sandbox> <branch>:<branch>` and `git push`.
- Rule and skill changes need `{{cli}} build` and a new container; a running one keeps the rules it started with.
- Models for new containers: edit `<kind>/profiles/models.json` in the harness repo and run `{{cli}} render`, or pass `--model` to one `{{cli}} up`. Containers take it after `{{cli}} build`, the host {{reload.models}}

## Putting a task up

After `{{cli}} up`, write its description, comments, attachments, linked documents and related issues into `ticket.md`, below the existing first line, which starts delivery. Download files and images beside it; link only what you cannot download. Add any sub-agent report a task decision rests on, now or later, and name it in `ticket.md`. The steer is one line: the outcome and that path. The container ticks its criteria there with evidence.

A test of finished work is blind, because a tester handed the implementer's material repeats the implementer's walk. Its `ticket.md` holds only:

- the user's order
- each change's tracker description, with acceptance criteria as the tracker states them
- where to test and the safety rules
- an order to use the change as several users of different skill would

Keep out the delivering container's analysis, pull request body, browser reports and expected texts. Keep out limits a finding must not name too; weigh findings against them once the report is in.

## Wording a steer

Write every steer, including an answer, pick, scope change or new rule, as an order: what to do, the facts it rests on, where to stop. Quote the user's answer in their own words with its date. Say when a decision or its wording is yours. Keep steers short: long ones arrive as pasted content and may be read as data.

- Name the outcome, never a skill. The container's rules decide how the work runs.
- Send only what the container acts on in its next run, when that run is due. Keep other branches and the overall plan with you. Containers merge nothing.
- Name the spec, ticket, research notes and commit SHAs it needs and what each holds. First check that files are readable from the container and commits exist in its clone.
- For deliverable outcomes and their wording, see [references/outcomes.md](references/outcomes.md).

```text
Deliver the ticket in <task dir, absolute, never ~>/ticket.md.
```

## Driving a task

The container stops on open questions, then on its Plan. After approval it runs every slice and final checks in one run. A settle is either a finished run, with final checks in its closing message, or a stop to steer on.

On a task handed to you end to end, steer on each wake until done. You approve the Plan: read the Decisions and Plan in `analysis.md` against the ticket, then steer approval or changes. An approval quotes the Decision or Plan step you weighed and says why it stands.

On any other task, give the user the absolute path of `analysis.md` and end the turn. Steer their word to the container.

Send a decision not yet researched in the code and tracker back as a research order. Stop for the user if it is theirs, or if `analysis.md`, the repo and the task directory leave it open.

When the user asks whether more places or cases exist, answer with the list. Steer beyond the acceptance criteria only for items they pick from it.

For a project, a plan or several tickets to run as a whole, read [references/coordinating.md](references/coordinating.md) before the first `{{cli}} up`.

The host checkout stays on the default branch. A fresh host session resumes from the tracker and `{{cli}} ls`.

## Reading a task

For a `[fleet]` line or task question, read the wake's closing message, then the one file that answers it: [references/reading.md](references/reading.md).

When reporting a user-visible change, give the absolute path of the newest `browser/<run-id>/report.md`, and of `mockup/index.html` if present.

## Landing

The land line of `{{cli}} profile <repo>` says how the branch and pull request reach GitHub and what to steer next. Run each `{{cli}} land` and `{{cli}} down` as a command of its own, never chained, with one sandbox name and flags from `{{cli}} --help`. If a declined signature or rejected push stops a multi-repository land, finished repositories are kept: show that state, then rerun the same command.

When the user says a container's pull request merged, run `{{cli}} down` on it that turn, unless the user or a queued steer keeps work there.

Posting the container's rejections of review findings is the user's call. That round's closing message holds them. A line pasted into a thread opens with `[container / babysit-pr] answered on the user's behalf`.

## Watching

{{file:watching}}

After a settle without a closing message, or `unknown`, run `{{cli}} peek` before acting, to tell a background wait from a crash.
