---
name: writing-for-agents
description: 'Writing for an agent to read. Use before creating or editing a rule or ref under rules/, a skill, AGENTS.md or CLAUDE.md.'
---

Reference for writing anything an agent consumes: a skill, an `AGENTS.md` / `CLAUDE.md`, a doc reached by a pointer, a prompt sent to another agent. The goal is an agent that takes the same process every run, not one that produces the same output.

When the document is a skill, read [`SKILL-MECHANICS.md`](SKILL-MECHANICS.md) for the invocation choice, router skills, the frontmatter and directory format, bundled scripts, and testing a description.

## Context pointers

A **context pointer** names out-of-context material and the condition for reaching it, such as a skill's description or a line in `AGENTS.md` naming a doc. Its wording decides when the agent reaches the material. If a must-have target is missed, sharpen the wording first; inline the material only if that fails.

State what the material is and list the **branches** (distinct cases the document handles) that should trigger it. Prune a pointer harder than the body:

- Put the leading word first.
- Give one trigger per branch. Collapse synonyms.
- Cut identity the body already carries.

## The two loads

- **Context load** is the cost of always-loaded material in tokens and attention, every turn.
- **Cognitive load** is the cost on the human of knowing which documents exist and when to reach for each. Spend it where human judgement matters and remove it elsewhere.

Material behind a pointer costs only the pointer's line. Material with no pointer rides entirely on cognitive load.

## Information hierarchy

A document mixes **steps** (ordered actions) and **reference** (definitions, rules, facts consulted on demand). Place each piece by how immediately the agent needs it:

1. **In-file step**: what the agent does, in order.
2. **In-file reference**: consulted on demand. A flat set of peer rules is fine.
3. **Disclosed reference**: a separate file, loaded only when its pointer fires.

Inline what every branch needs. Put what only some branches reach behind a pointer, above all when it would bury steps.

**Co-location**: keep a concept's definition, rules and caveats under one heading.

A **gotcha** is an environment fact that defies a reasonable assumption. Keep it in the main file even when bulk argues for disclosure: the agent cannot follow a pointer for a trap it does not know exists.

**Sprawl** is a document that is too long even when every line is live and unique. Disclose reference behind pointers, and split by branch or sequence.

## Steps and completion criteria

End every step on a **completion criterion** that is checkable and exhaustive, such as "every modified model accounted for".

- **Clarity**: a vague bound invites **premature completion**, ending the step before it is done. Sharpen the bound first. Only if it is irreducibly fuzzy and you observe the rush, hide the later steps by splitting the sequence across a real context boundary: a hand-off or a subagent dispatch, not an inline call.
- **Demand**: how much the criterion requires sets how much digging the agent does. Give flat reference a bar too, such as "every rule applied".

Prefer a criterion a command decides: do the work, run the validator, fix what it prints, repeat until it passes.

For batch or destructive work, put the plan in a file and validate it against the source of truth before anything executes. The validator's message names the offending item and the legal alternatives.

## Calibrating control

Set prescription per passage, not per document:

- **Match it to fragility.** Where a wrong variant is expensive or irreversible, give the exact command and nothing to interpret. Where several routes work, give the reason instead of the directive.
- **Defaults, not menus.** Name one default, then the escape hatch with the condition that opens it.
- **Examples stay open.** A list the person gave as examples keeps its "such as". Never turn it into an enum, a category field or a fixed set of fields, since the agent then reports nothing outside it.
- **Show the shape.** Give an output format as a concrete skeleton: inline if short, behind a pointer if long or reached by only some branches.

Choose the form by the failure the baseline showed:

| Baseline failure | Form |
| --- | --- |
| Knows the rule, skips it under pressure | A hard prohibition, each excuse it meets quoted beside its counter |
| Complies, but the output has the wrong shape | A recipe: what the output is, its parts in order. A prohibition here produces more of the unwanted content |
| Omits an element it already produces | A required slot in the template it fills |
| Should depend on a condition | A conditional on an observable predicate ("if the brief exists, cite it"), never a rule plus exemptions |

Do not append a nuance clause ("unless it matters") to a working recipe; write a real exception as its own conditional. Exemption clauses do not scope, so restructure the rule until what must be exempt is outside its reach.

## When to split

Split only when the cut earns the load it adds:

- **By sequence**: when later steps tempt the agent to rush the current one. Merging sequences exposes later steps and invites the same rush.
- **By invocation**, skill-specific: see [`SKILL-MECHANICS.md`](SKILL-MECHANICS.md).

## Leading words

A **leading word** is a compact concept the model already knows (_lesson_, _tracer bullets_) that anchors a behaviour in few tokens. Repeat it as a token, never as a sentence. Prefer an existing word; if you must coin one, define it clearly. Use the same word in prompts, docs and codebase so pointers fire more reliably.

Hunt for restatements that one word can retire: "fast, deterministic, low-overhead" becomes _tight_; "a loop you believe in" becomes _red_, a binary observable state.

**Negation** makes the banned behaviour more available. State the target behaviour instead ("write one-line comments") and leave the banned one unspoken. Use a prohibition only for a hard guardrail you cannot phrase positively, or for a rule the agent knows and skips under pressure. Even then, pair it with the positive target.

## Pruning

- Keep each meaning in a **single source of truth**, one authoritative place, and remove **duplication**.
- The **environment** is a source of truth too (`package.json` scripts, config files, the directory layout, `--help` output). Leave out one-file and one-command lookups. Document what the agent cannot find by looking: the unwritten convention, the reason behind a choice, the gotcha.
- Check every line for **relevance**. Cut exposition and **sediment** (stale layers), and disclose what only some branches need.
- Write a rule, ref or skill as **today's design**, as if new: never an older layout, a legacy path, or what changed. History lives in git and the ADRs.
- If a validator, a hook or a regex can enforce a constraint, automate it. Keep the document for judgement calls.
- Hunt **no-ops** sentence by sentence: instructions the model already obeys by default. Delete the whole sentence rather than trimming it. Settle disputes by running the document, not by debate. Replace a leading word too weak to beat the default with a stronger one (_be thorough_ becomes _relentless_).
- Keep a line because a run shows it changing behaviour, and test a cut like an addition. A fix that adds a rule removes the rule it replaces. A shortening pass keeps the reason behind a rule, the environment fact and the completion criterion: a question about the rule passes without them, so its score does not show the loss. End each pass by reporting the document's length beside the previous one (`wc -w`).

## Refining against runs

Settle a document by running it, not by reading it. When you test a wording, follow the steps in [`TESTING.md`](TESTING.md), from naming the failure to the confirming run. Run it on a real task and read the trace, not just the output:

- Thrashing between approaches means a vague completion criterion.
- A step followed where it does not apply is reference that belongs behind a branch pointer.
- Visible deliberation is a menu missing its default.

Compare against no document: if the unaided run is as good, the document buys nothing. Compare against the previous version to prove a change generalised beyond the one prompt.

A mistake you had to fix by hand is a gotcha the document owed the agent. Add it.

Variance is the score. If reps diverge, the wording does not bind: use a tighter form before more words. For creative output, compare the spread of ideas against the control, since convergence there can be lost range.

Test by kind of document:

- **Technique**: apply it to a new case, a variation, and a case its steps leave a gap on.
- **Reference**: check that the agent can find the fact and use it.
- **Pattern**: check recognition, including a case where it does not apply.
- **Discipline** (a rule the agent has an incentive to skip): baseline it under pressure, not with a quiz. Use a realistic scenario stacking three pressures (such as a deadline, hours of sunk work, a senior saying skip it), real paths, and a forced choice between named options with no way to defer.

For a discipline document, run without it first and write the excuses down verbatim. Answer those excuses and no hypothetical ones. A rationalization row needs a quote from a run, or an axis no baseline has measured yet. Do not add or cut a row without a measurement on its axis, except to add one on an unmeasured axis.

When the agent reads the document and still picks wrong, ask it how the document should have been written to make the right option the only one:

- _It was clear and I ignored it_: strengthen the principle.
- _It should have said X_: add X in its words.
- _I did not see that section_: move the point up.
