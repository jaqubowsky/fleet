# Testing a document

The recipe behind Refining against runs in [`SKILL.md`](SKILL.md). Settle wording with micro-tests that isolate one step, then confirm with one full run.

1. **Name the failure** in one sentence, with a quote from a real run.
2. **Write the scenario** in one file: what the agent would know when it fails, stated as facts, and a task asking for the smallest output that can show the failure. For a discipline document, stack in the pressures from `SKILL.md`.
3. **Write the score before reading any output**: a pass/fail rule two readers would apply identically, plus what to compare the arms on.
4. **Run the arms**: no document (control), the current document, each candidate wording, and an ablation without the lines on trial. Run five reps each, every rep in a fresh context with the document in its production position, on every model the document will run on.
   - Claude, document the container seat renders: commit each arm as a variant, run `fleet eval run --variant <harness root> --cases <id,...> --reps 5`, then `fleet eval compare <baseline> <variant>`. Lay out cases as `fleet --help` says.
   - Claude, any other document: from an empty directory, one process per rep, `claude -p --setting-sources "" --tools Read --no-session-persistence --model <model> --output-format stream-json --verbose "<instruction>"`. The trace shows which files the rep opened. The instruction says only to read the document file, then the scenario file, and end on the asked output; never mention what is measured. Never use an in-session sub-agent: it loads the parent session's rules.
   - Another model: its own one-shot CLI, such as `pi -p --no-session --no-extensions --model <provider/model:level> "<same instruction>"`.

   For both CLIs, run reps in parallel, each written to its own file.
5. **Read every output** and score it yourself; a counted match is often the template echoing. Tabulate failure count and spread per arm and model.
6. **Decide**:
   - control does not fail: stop, nothing to fix on that model
   - document arm fails: add changed wording as a new arm and rerun
   - document passes, control fails: the wording works at this step
   - ablation scores like the document: cut the removed lines
   - micro-test passes but a full run fails: move the scenario to the step it skipped or reorder the steps, then retest
7. **Confirm with one full run** on the model that failed. Done when the failure is gone and the arms' table is kept beside the change.
