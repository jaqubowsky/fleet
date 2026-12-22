---
name: boy-scout-rule
description: 'Correct the project notes that misled a turn: the runbook, the project overlay and the project skills. Use before the closing message of a turn that a note misled, or that lost a rerun to a fact no note held.'
---

# Boy scout rule

## 1. The entries

List, by file and heading, entries that misled this turn, missing facts that cost a rerun, and entries this turn wrote or edited with the others under that heading.

## 2. A verdict per entry

Look names up in the last fetched base, never a local branch: `git grep -F '<name>' origin/<base> -- <dir>` or `git show origin/<base>:<path>`. This turn's runs decide behaviour.

- Untrue, or failed this turn with a named cause: rewrite to what the code shows, or delete if nothing replaces it.
- Duplicate cause or missing fact: keep one entry, in the file whose scope fits.
- Date, ticket id, commit SHA, count, run-log path or former state: rewrite as today's design.
- Steps run by hand this turn: replace with a line naming a new `run.sh` subcommand or `runbook/bin/` script, proven this turn.
- Undecided: only report it as unverified.

If this turn's own branch makes an entry untrue, only report its new text until merge.

## 3. Where the edits land

Edit the runbook in place. The project overlay and skills are copies: only propose their edits in the report.

`wc -w` each runbook file before and after editing; only a missing fact may grow it.

## Report

One block in the closing message:

```text
project notes                    words         edits
runbook/gotchas.md               4210 -> 4035  rewrote "Totals cache"
unverified   runbook/run.md, "Report export"
after merge  runbook/features/login.md, "Signing in": "<new text>"
proposed     overlay, "## Gates": "<current text>" -> "<new text>"; evidence: <command>
```
