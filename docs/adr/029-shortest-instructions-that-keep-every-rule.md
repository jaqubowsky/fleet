# Keep instructions at the shortest text that keeps every rule

## Context

The rules, refs, agents and skills held about 35,000 words. Opus 5.6 follows part of that text without reading it, and Anthropic's guidance for the model is to cut instructions it no longer needs. Length alone is no ground for a cut, so each document was measured on 2026-12-22, all runs on `claude-opus-5-6` at medium effort.

- `core.md`, `prose.md`, `design.md` and the `tdd` files: tasks with a key written beforehand, five runs each with no document, the full one and the short one.
- Every other document: a fresh run read the full text and wrote one situation per rule with the behaviour it demands, a second run wrote the rules the first had missed, and fresh agents answered with no document, the full one and the short one.

| Documents | No document | Full | Short |
| --- | --- | --- | --- |
| `core.md` | 65/100 | 100/100 | 100/100 |
| `prose.md` | 61/65 | 64/65 | 62/65 |
| `design.md` | 85/95 | 93/95 | 94/95 |
| `tdd` | 62/70 | 70/70 | 70/70 |
| `sandbox.md` | 20/56 | 56/56 | 55/56 |
| `deliver-ticket` | 30/56 | 56/56 | 56/56 |
| `babysit-pr` | 26/56 | 55/56 | 55/56 |

The procedural documents carry knowledge the model lacks, so they lost words and kept rules. The craft documents mostly restated what the model does unprompted.

A question about a rule does not show every loss, so two more tests ran on what the cut had removed.

- Pressure: a deadline, a senior asking to ship, two failed fixes and a forced choice. The short `diagnosing-bugs` held in 2 of 5 runs, the full one in 5 of 5. One sentence naming the excuse brought it back to 5 of 5, as the whole table did. Seven other documents under pressure of the same kind scored 5 of 5 in both versions.
- Pages: a landing page and an app screen drawn from one brief. The short `design.md` gave a cream background on 4 of 6 pages, and one on 8 after the named defaults returned.

## Decision

An instruction file holds commands, paths, permissions, stop conditions, formats and the rules a run shows the model breaks without them. The reason behind a rule, a fact about the environment, the condition that ends a step and a named design default count as rules and stay. General explanations, second statements of a rule and examples beyond the one that pins a format stay out. A cut ships when the short text scores like the full one on questions written from the full one. A lost rule goes back in. Rules on permissions, approvals and safety keep their full scope whatever the score, because a question about them tends to give the answer away. A line written against an excuse is cut only after a run under pressure.

## Considered options

- An "Adding soul" section in `prose.md`, asking for opinions and a personal voice. All five messages to a shop owner then carried an opinion no source held, and none of the five written without it did.
- A second reader for the frames of a browser walk. The walk's own reading found all six planted defects in five of five runs, so a second one adds cost and finds only minor extras.
- A rule to compare a mockup with the ticket's text. The analysis found both planted contradictions in five of five runs without it.

- The table of excuses in `diagnosing-bugs`. One sentence in the step it guards scored the same.
- The sketch example in `pr` and the filled example of a technical choice in `analyze-task`. Four runs of each without the example kept the format.

## Consequences

The changed files hold about 21,200 words. No run used the models pi runs on, so the short text is unmeasured there. The measurements ask about one decision at a time, so they do not show whether a rule holds late in a long ticket. The count of review findings, reruns and steers per ticket, before and after, shows that.
