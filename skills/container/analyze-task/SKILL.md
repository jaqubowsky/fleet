---
name: analyze-task
description: 'Turning a ticket, bug report or feature request into an evidence-backed analysis before any code is written. Use when the user asks what a piece of work involves, what is really broken, or how big it is.'
---

# Analyze task

End at a proposal and the ticket's acceptance criteria. Implementation needs a separate request. Reproduction tests, harnesses and reversible probes are allowed within existing permissions. Keep artifacts identifiable, remove temporary instrumentation before handover, report anything retained. Pass this boundary to every delegated agent.

## Read the sources before reading the code

Read each source that can change scope or behavior:

- Tracker: the description, every comment with author and date, attachments.
- Every linked issue of any relation, one level deep, with its comments. Stop when a link leaves the analyzed flow.
- Outbound links: list them and say which you could open.
- Repository: README at the root and module, CLAUDE.md, AGENTS.md, CONTRIBUTING.md, `docs/`, in particular `docs/adr/`, comments and docstrings in touched files, and `git log -p` where the code looks deliberately odd.

Cite every source that changed a conclusion: issue URL, or `path:line`.

Only the original request and user amendments define scope; a recommendation in a comment does not. Overturn a recorded ADR only explicitly, in writing. Where a source contradicts the code, quote both and say which wins: the code and accepted user scope.

If the sources leave unclear what the task asks, or the one that would settle it does not open, end the turn on that question before investigating. Name any other source that does not open and label the conclusions it could change provisional.

## Choose the investigation path

Choose from the described behavior, not the label or title. State the path.

- New behavior: trace the existing behavior from its entry point to the gap. Areas that can be read apart go to parallel `explorer` runs.
- Broken, slow, visually incorrect or regressed: diagnose with a feedback loop, reproduction, hypotheses and instrumentation.
- Both: diagnose first, then trace. Keep causes, fixes and additions distinguishable.

Stop before the fix. Present the symptom, the reproduction command and result, the supported cause, and the proposed fix with its verification. Without a reproduction, report an incomplete diagnosis.

## Trace the current behavior

Check each criterion's target, in the form of {{refs.ticket}}, against the original request and user amendments, even when a derived ticket states it. Carry source and target beside the criterion into the ticket.

Follow every reachable branch from the mounted entry point to the user-visible outcome, including callers, feature flags, permissions, failure, cancellation, retry, empty selection and partial validity where relevant. Separate active code from unmounted or legacy code. Read the existing tests. Stop when each branch is accounted for and each requirement has evidence or an explicit gap. Record what the code proves, what you executed, and what stays unverified.

## Bound the changes

Classify by relationship to the task, not by mention in the ticket.

| Classification | Treatment |
| --- | --- |
| Missing required behavior or supporting dependency | In scope with evidence, backend included |
| Defect affecting use of the changed flow, including recovery and error visibility | In scope, even if pre-existing or absent from the ticket, with reachable scenario, user impact and acceptance check |
| Improvement to touched code | Propose separately from requirements, with benefit, bounded change, cost and regression risk |
| Working behavior | Reuse and preserve |
| Finding outside the flow, or broad redesign | Report for awareness; keep out of steps and criteria |
| Suspected defect or uncertain dependency | Investigate; if unresolved, name the evidence gap and needed check |

## Present

The written copy is the report: `Commit: <sha7>` of the HEAD analyzed, then the three sections below, in order. A task that comes out as one slice modifying no seam another caller uses keeps each section to its first part: the Verdict with any open question, `Settled`, and the slice. The reply is short: the Verdict, the absolute path of the report, then the open questions.

Before the report, write the `Acceptance criteria` section at the end of the ticket in the ticket template's form: concrete values, boundary cases, adjacent behavior that must stay. Keep existing criteria and add what the sources require.

### Findings

#### Verdict

At most three sentences: what the task is and whether the ticket's scope holds. For a bug: symptom, cause (not the layer where you noticed it), reproduction command and result. One more sentence says what the reader decides: the open questions, or the Plan.

#### Where it lands

The place the change lands, marked as chosen, then every other place matching the request's words, one line each with what tells it apart.

```md
- `/projects/:id/trash` restore button (chosen): the request names deleted projects
```

#### What this rests on

One row per finding that changed a decision, not one that only confirmed. Cells are phrases.

| Finding | Evidence | Consequence |
| --- | --- | --- |

#### Out of scope

One line per item, with the reason.

#### Open and unverified

One line each: open questions with the decision each blocks, sources you could not open, checks not run.

### Decisions

`Settled`: one line per decision on what will be built, with the source or the user's dated answer that settled it. A product decision no source settles is an open question.

`Technical choices`: what you chose or assumed by default, one block each, written for a reader who has not met the mechanism.

```md
- <choice>
  Problem: <what goes wrong without it>
  How it works: <mechanism>
  Turned down: <alternative, and why>
  Worth remembering: <lesson>
```

### Plan

With a decision open, this section holds one line: waiting on the open questions. Otherwise write the Plan last.

A numbered list of slices in implementation order, each one commit: what it delivers, the acceptance criteria it closes, and its test seam, plus what it changes and the slices it waits for. Group by user-visible behavior, in full sentences; name a file only where behavior leaves it unclear. Every criterion is closed by some slice.

```md
1. Restoring a project with its files
   Delivers: the owner gets the project back with the files deleted with it. Files deleted earlier stay in the trash.
   Changes: `~ restoreProject`, `~ files.deleted_batch_id`.
   Closes criteria 1 and 2, proved by a `restoreProject` service test. Waits for nothing.
2. The restored count on the trash list
   Delivers: after a restore the list says how many files came back.
   Changes: `+ restoredFiles`, `~ TrashPage`.
   Closes criterion 3, proved by a trash page component test. Waits for slice 1.
```

Then `How it connects`: numbered steps in the order they run, from the trigger to the outcome, one sentence each, for a mid-level developer of this repository.

Then `What changes`: one line per changed thing, grouped by kind, marked `+` new, `~` changed or `-` removed. Kinds are what the change touches, such as database, API, config, job or screen. The database kind opens with what the migration does to existing rows and whether it reverts; its lines give table, column and type, and an index names the query it serves. List a screen when a mockup exists, by its slug.

```md
Database: adds an index, existing rows stay, reverts.
- `~ files.deleted_batch_id` uuid, new index: the restore finds a batch's files by it
```

End the reply with unresolved decisions only, as a list the written copy omits. With none left, the unapproved Plan is the one question, "The Plan above", with options "as listed" and another cut. For an accepted Plan, cite its approval and state the approved next step.

```md
1. <decision>
   Checked: <the sources read, and why they leave this open>
   - <option> (recommended). Downside: <one>
   - <option>. Downside: <one>
```

Rules for the report:

- Cite in the Evidence column: `path:line`, issue ID, commit. Never list what you read in a separate section.
- Write nothing about your own process or earlier conclusions.
- Split a finding that needs a paragraph, or move it to Out of scope.
- Put further detail in the ticket's criteria or Decisions.

## Rationalizations

| Excuse | Reality |
| --- | --- |
| "The linked issue is a separate bug, a separate ticket." | Reachability during use of the changed flow decides scope. A feature that reads through a path inherits its bug. |
| "The analysis is in the file" | The reply still fills its slots. |
