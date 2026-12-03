# Test finished work from a blind ticket

## Context

The person suspected that staging checks were biased, because the host writes the container's ticket knowing how the change should behave. The tickets of the staging checks of 2026-11-30, 2026-12-01 and 2026-12-02 quoted the expected screen texts, pointed at the delivering container's task directory, ordered "the local walk to repeat on staging", and listed the limits not to report as bugs. All three found no bug. The staging test of the warehouse module on 2026-11-18 had a different ticket, the person's "tak jakby pare osob roznie zaawansowanych probowalo korzystać z modułu", and found 4 wrong and 24 odd behaviours. Two of them, 2.15 (a KSeF invoice whose seller is no linked contractor leaves the supplier empty) and 2.19 ("Utwórz kartotekę" from an unknown invoice unit makes a product with no unit, silently), sit inside FLO-2237, whose own local walk had passed.

On 2026-12-03 the bench reran a test of FLO-2237 on its frozen base `24abf24b41`, before both fixes, with a runbook copy that had lost the line describing the fixed behaviour. The rubric was written before the first run. Three runs got the implementer's ticket, analysis and browser reports with the order to repeat the walks. Three got only the tracker's description and the person's order quoted above.

| arm | 2.15 found | 2.19 found | cost per run |
|---|---|---|---|
| implementer's material | 0 of 3 | 0 of 3 | $9.59 to $11.45 |
| blind | 2 of 3 (one a variant: the seller was a contractor, unlinked) | 2 of 3 | $10.25 to $12.67 |

No blind transcript read the fix task, the staging report or the rubric. Each blind run also gave a verdict on all eight acceptance criteria of the ticket. The two arms differ in two things at once, the material withheld and the order to explore, and the run measures them together.

A code review of the same diff, three reviewers given the implementer's analysis and three given the tracker's description only, found neither bug in either arm. Both bugs show only with a specific invoice, which the diff does not reveal.

## Decision

A test of finished work runs from a blind ticket, in a container that did not build the change. The ticket holds the user's order, each change's tracker description with its acceptance criteria, where to test and the safety rules, and orders the container to use the change as several users of different skill would. The delivering container's analysis, pull request body, browser reports and expected texts stay out, and so do the limits a finding must not name; the host weighs findings against them after the report. The host skill carries the rule; the flowMEE overlay's staging check orders the blind walk.

The code review keeps its packet, the implementer's analysis included, since the measurement showed no difference there. `check-feature` in the delivering container is unchanged and unmeasured.

## Consequences

A blind run reports more: 14 to 16 findings against 3 to 7, and nobody graded how many are real, so the host spends a sorting pass on every report. One blind container replaces the criteria walk, since it gives the same per-criterion verdicts. The evidence is one ticket and three runs per arm. The check is the bug count of the next staging checks against the three of 2026-11-30 to 2026-12-02, and a rerun of the seeds `~/.fleet/bench/tasks/replay-2237-criteria` and `replay-2237-blind` after a change to either rule.
