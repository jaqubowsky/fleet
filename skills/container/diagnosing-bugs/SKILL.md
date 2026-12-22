---
name: diagnosing-bugs
description: 'Use when something is broken, throwing, failing or slow, when the user says "diagnose" or "debug this", or when the user describes a visual defect in their own words, in any language ("it''s crooked", "it jumps", "still wrong"). Also use unprompted the moment a second attempted fix for the same symptom fails.'
---

# Diagnosing Bugs

After a second failed fix for one symptom, stop patching, say so, and start at step 1. Keep failed patches until the loop is red, then prove reverts with it. Revert an independently harmful patch separately, with its own check.

Replace secrets with `<REDACTED>`, read credentials from env vars, and show only signal lines. If that cannot settle the bug, ask the user.

## Steps

1. **Symptom.** Write down the user's exact symptom: the error text, the wrong output, the timing, the screen and action. Done when a check can tell it from a nearby different one.
2. **Loop.** Show a small command going red on that symptom, repeatably, unattended, in seconds. Load the `playwright-cli` skill before using it. Shrink the scenario only to sharpen the next experiment or regression test. For a visual symptom without browser automation, a flaky bug, a workspace tests dirty, or no loop after cheap options, read [references/hard-bugs.md](references/hard-bugs.md).
3. **Cause.** Rank hypotheses that predict different results, including each difference from the nearest working example. Tag debug logs with one prefix (`[DEBUG-a4f2]`). Fix only after the loop shows a result only one hypothesis predicted: a red test on a suspect the grep found, plus a theory, is still step 2, and a deadline does not change that. Causes outside your reach stay unknown even when injection reproduces their effect.
4. **Fix.** First see the regression test fail at the seam reproducing the real pattern; report if only a shallower one exists. Fix only the source of the bad value in that commit. Then the test and original loop must pass.
5. **Close.** Remove debug lines and throwaway harnesses. Before or with the fix, record where the reviewer reads: symptom, cause, reproduction, what it rests on, what stays open, and any structural prevention.

## Stop

Stop and tell the user what you tried and the one input that would unblock you when that file's options yield no red loop, the next experiment needs access only they have, or a third fix fails. After the third, name the recurring coupling and propose a structural change before more code.
