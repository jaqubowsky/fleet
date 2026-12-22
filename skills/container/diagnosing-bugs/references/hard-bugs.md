# Hard bugs

Use from step 2 or 3 of the skill when the cheap loop is not enough.

## More ways to build a loop

1. Replay a saved real request, payload or event log in isolation.
2. Build a throwaway harness: one service, dependencies doubled.
3. For "sometimes wrong output", run a thousand random inputs.
4. Between two known states (commit, dataset, version), automate the check and `git bisect run` it.
5. Diff one input's output across two versions or configs.
6. If a human must act, use `scripts/hitl-loop.template.sh`.

**Visual symptom with no browser automation**: go straight to the HITL script. Request exactly one measurement per round.

**Something dirties the workspace during the test run**: `bash scripts/find-polluter.sh <path-that-appears> <test-glob>` stops at the first test file that creates it. `TEST_CMD` overrides `npm test`.

**Non-deterministic bugs.** Raise the reproduction rate until a run tells the hypotheses apart.

**No loop at all.** Ask the user for the reproducing environment, a redacted artifact, or permission for temporary production instrumentation.

## Finding the layer

If every hypothesis lands "somewhere in there", log data in, data out and config at every boundary in one run, under one `[DEBUG-...]` tag. Log env values only as present or absent.

Rule out an environment difference only by reading the failing environment itself: the deployed image (`node -p process.versions`) or lockfile at the deployed tag. Otherwise it stays open, and the diagnosis names the command that would settle it.

## Performance

Measure a baseline before fixing, then bisect against it. Logs are usually the wrong probe.
