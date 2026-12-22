# Task directory

Each task has one directory, `$FLEET_ARTIFACTS/$SANDBOX_NAME/` (`~/.fleet/tasks/<primary repo>/<sandbox>/`). `{{cli}} up` creates it; `{{cli}} down` keeps it. Write no status file. End each turn with the closing message your container rule shows.

## Files

Use only these files. Leave git and pull request state out. A multi-repository integration test report records every full SHA.

```text
permissions.md what each seat may do per repository; {{cli}} up writes it
repositories.json  multi-repository clones' path, base, base SHA, branch; the host's copy is authoritative
project.md     how the primary project meets the rules, from ~/.fleet/config/projects/<owner>/<repo>.md; {{cli}} up writes it
projects/      other repositories' overlays, by workspace basename
ticket.md      host's requirement below {{cli}} up's first line, then the analysis's Acceptance criteria
analysis.md    Findings, Decisions, Plan
review.md      the one whole-branch review: Review and Required fixes lines, findings, checks read, shared seams
friction.md    notes for this setup's maintainer
browser/       <run-id>/report.md, a list of frames, one line each with the criterion and verdict, beside screenshots and a walkthrough video; scripts/, reusable login, seed and walk scripts
mockup/        only when ordered: index.html (the one board), board.js, <slug>/ per live mockup with screenshots
logs/          sessions/, activity.jsonl, usage.json, memory.json, image-stamp (the image's harness commit), <skill>-<id>/ evidence
```

`$FLEET_ARTIFACTS/runbook/` is the primary repository's shared runbook; others use `$FLEET_ARTIFACTS/../<repo>/runbook`.

- App start goes in `run.sh` and `run.md`, one screen's facts in `features/<screen>.md`, surprising environment facts of no screen in `gotchas.md`, cross-repository wiring in the calling repository's runbook.
- Entries state today's symptom, cause, and fix or command, one entry per cause. Dates, ticket ids, SHAs, counts and log paths stay in the task's `logs/` and closing message.
- A `gotchas.md` too long to read whole is split into `## ` sections by the kind of step and opens with `## Before you run`, a table that names for each command or step the entry or section to read before it. Add a command's entry and row together.
- `gate-base/` holds only `<sha7>.md`, one commit's gate results, and `container-<stamp>-<lockfile>.md`, failures the container causes, as {{refs.gates}} specifies.

Keep one short file per name above `logs/`. Update top-level files in place; delete those without a role. Only append to `friction.md`, one thing per entry:

```text
## <the thing, one line>
<what happened and its cost, or what to change and where>
Quote: <verbatim command or line, if any>
```

- Findings stay anchored to the analyzed commit.
- Update changed criteria in `ticket.md` and changed Decisions in `analysis.md` before the code.
- `review.md` covers only its named range; its findings close in its addendum. Before a new review, move the old one into its `logs/review-<head-sha7>/`.
- Each browser run, cleanup included, gets a new `browser/<run-id>/report.md`.
- Keep historical evidence under `browser/` or `logs/<skill>-<id>/`, linked from the current top-level file.
