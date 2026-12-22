---
name: two-axis-review
description: 'Independent review of one diff for correctness and engineering quality, by a reviewer that never saw the implementation. Use on uncommitted work before its commit, or when the user orders a review of a range, a branch or a PR.'
compatibility: Requires git, jscpd for clone detection, and the `reviewer` sub-agent
---

One `reviewer` sub-agent reviews one diff on both axes, told nothing of how the implementation went. Its output is `review.md` where your seat's rules keep it, else where the user names.

## Process

### 1. Pin the diff

Uncommitted work: run `git add -A -N`. The range is `<HEAD-sha>..working tree`. Continue only if `git diff HEAD --stat` is non-empty.

Otherwise the fixed point is what the user named or, for a delta your seat's rules order, the head in the last `review.md`'s Range line. If missing, ask. Continue only if `git rev-parse` resolves it and `HEAD`, and `git diff <fixed-point>...HEAD --stat` is non-empty.

If a rebase left that head off the branch, compare `git diff <last Range> | git patch-id --stable` with `git diff <onto>...HEAD | git patch-id --stable`; `<onto>` is the commit rebased onto. Equal ids: the review stands, stop. Different ids: review only what `git range-diff <range-base>..<range-head> <onto>..HEAD` shows changed.

Write the range in SHAs: `<base-sha>...<head-sha>`.

### 2. Gather the evidence

The evidence directory is `logs/review-<head-sha7>/` beside `review.md`:

- `diff.patch`: `git diff <base>...<head>`. `changed.txt`: `git diff --name-only --diff-filter=ACMR <base>...<head>`. For uncommitted work, use `git diff HEAD` in both.
- `commits.txt`: `git log <base>..<head> --oneline`; none for uncommitted work.
- `clones.txt`: one line saying so if only config, CI workflows or docs changed, a gate check already runs jscpd (name it), or `command -v jscpd` finds nothing. Otherwise run the detector once, per [clone-detection.md](clone-detection.md).
- Checks: name gate logs already written on this same tree, and the future logs of checks your seat's rules run alongside or after this review; run neither. Run what remains of the gate command, typecheck and lint once each, logged here. Name a check that cannot run as not run.
- `red/`: copies of this work's red logs. Each changed test file without one is a line in `red/missing.txt`.
- Check logs past 200 lines: `grep -F -f changed.txt <log> > <log>.changed`.

### 3. Name the standards

Collect the paths of repo documents on how code is written (`CODING_STANDARDS.md`, `CONTRIBUTING.md`, `CLAUDE.md`, `AGENTS.md`, `docs/`) and [quality.md](quality.md). The reviewer reads them itself.

Supply these axes:

- Axis 1: correctness and fulfillment. Against the original ask and the plan, find missing, partial or unrequested behavior, wrong results, reached edge cases, regressions, integration gaps, missing regression evidence, and every production stub the ticket's Out of scope does not name. Quote the requirement for each finding.
- Axis 2: engineering quality. Apply repository standards, then the questions of `quality.md`. Check unnecessary complexity, architectural fit, scope, and security or performance the diff reaches. Rule each clone pair shared knowledge or independent copies, with evidence.

### 4. Run the reviewer

{{review.call}} The task text carries, in this order:

1. the range
2. the ticket and analysis paths, else the task prompt, quoted; for a delta, the ticket section that set the round, quoted, and the last `review.md` path
3. the evidence directory and its files, except `pairs.tsv` and logs with a `.changed` cut
4. each check log, or its cut, with its exit code
5. the standards paths
6. both axes, and the content of `clones.txt` in one fenced block

Every claim quotes an evidence file.

### 5. Hand back

Report the `review.md` path, whether it covered its whole range, whether a break must be fixed, and the finding count per axis. The task stays open while part of the range is unreviewed, or a proven break of an acceptance line or a correction required before release is unfixed. Its acceptance and final gates still decide readiness.

Make the smallest fix for what a test or trace shows broken. A finding neither reproduces stays unbuilt. Do not build a fix that leaves the task, into a shared package, a public API or an external contract. Ask the user about product decisions.

Put Not covered items that name future work into the file that work starts from. If a fix changed the tree, run the gate command once more. Then add to `review.md`:

```md
## Closed after review

- P<0-2> <finding>: fixed, <test name, or log path:line>
- P<0-2> <finding>: host, <why its fix leaves the task>
- P<0-2> <finding>: not reproduced, <the test or trace that stayed green>
- P<0-2> <finding>: user, <the question asked>
- `<gate command>`: exit <n>, <log path>
- Unreviewed: <each file a fix added outside `changed.txt`, or none>
```

Keep the Range pinned to the reviewed diff. The next review covers the delta from the reviewed head, or a range the user names. Checks after commit or rebase go in check logs or a new browser run report.

## Done

`review.md` names the pinned range, every changed file under a finding or Correct, a ruling on every clone pair, every check under Checks read, and under Shared seams every modified symbol other callers use, or none. The addendum closes every finding and fills the Unreviewed line.
