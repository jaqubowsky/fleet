---
name: audit-harness
description: 'Review a coding session for friction, mistakes and slack. Suggest the smallest harness changes, each with evidence and the check that would settle it. Report only; nothing is edited.'
disable-model-invocation: true
---

# Audit harness

Audit how work runs at `{{root}}` and in the process around it. End with proposals and edit nothing: changes are the user's call.

## 1. Read the session

[references/extract.md](references/extract.md) gives session stores, extraction commands and the `friction.md` listing. Bench runs, `~/.fleet/bench/runs/<tag>/<task>-<rep>/`, are sessions too.

## 2. Find friction

Read each `friction.md` of the window first, before any transcript. Confirm its entries in that task's transcript, and count entries that share a cause as one.

Then look in the transcripts for mistakes, repeated commands, tool errors, user corrections, missing information, oversized tool results, instructions that were followed to a bad outcome, and the person's own habits that cost turns.

## 3. Find slack

Include:

- Always-loaded files, listed in the first `instructions` attachment: name the largest by size and each sentence the runs show is a no-op, and move branch-only reference behind a pointer.
- A demand repeated across steers or messages, with its count: it belongs in the skill, overlay or profile that would have carried it.
- A step done by hand from a runbook becomes a command.
- Work the person did that the agent could have done, and a decision the agent took that was the person's.
- Skills needed together that never name each other.

Look here also when nothing failed. Each candidate of steps 2 and 3 needs a quote with source line, count or size. If there are none, say so and stop.

## 4. Find the smallest fix

Look in the harness source for an existing solution first. Check shared sources, `pi/` and `claude/`; state if a proposal fits only one.

A candidate is ready when its evidence, cause, fix, check and cost are known. Prefer removing the cause over adding instructions, and look for an existing check that was not run. Name the cheapest check that could show the fix does nothing; draft missing ones. Layouts are in `fleet --help`.

- One-turn decision: a `fleet eval` case of kind `bad` with its control. It covers only claude container rules and counts only if current rules fail at least half its reps.
- Ticket-wide behaviour: the same count on ordinary tickets before and after, from each task's `logs/usage.json` and transcripts.
- Model or seat swap: `fleet bench run` of both image tags on the same seeds.
- Deletion: the rule's `guard` case without the rule.

## 5. Report

Follow [references/report.md](references/report.md). Order friction by safety and task completion, then wasted work; order slack by savings. Save the report only if asked.
