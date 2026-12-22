# Skill mechanics

The skill-specific branch of [`writing-for-agents`](SKILL.md). Everything else about writing a skill is in `SKILL.md`.

## Invocation

- **Model-invoked**: the agent, other skills and the human can all reach it, but its `description` is always loaded. Omit `disable-model-invocation`. Write a model-facing description of the trigger branches, following the pointer-writing rules in `SKILL.md`. Say when to reach for the skill, never how it runs.
- **User-invoked**: only the human can invoke it, by typing its name. Set `disable-model-invocation: true` and make `description` a one-line human-facing summary without triggers.

Pick model-invocation only when the agent or another skill must reach the skill on its own.

Reference that several skills need can live in a model-invoked, all-reference skill. If two user-invoked skills share it, put it in a plain file outside the skill system.

## Testing a description

Test a model-invoked description by running it. Collect ~20 realistic prompts labelled should-trigger or should-not, and run each three times. A trigger rate above 0.5 passes. For negatives, use near-misses that share the skill's vocabulary, not unrelated prompts. Hold back ~40% for validation and tune only on the rest.

A one-step request the agent already handles unaided will not trigger a skill, whatever the wording.

## Splitting by invocation

Split off a model-invoked skill only when a distinct leading word you actually use in prompts should trigger it, or another skill must reach it. The sequence cut is in `SKILL.md`.

## Router skills

When there are too many user-invoked skills to remember, add one user-invoked **router skill** that names the others and when to reach for each. It can only hint, never fire them.

## Format

A skill is a directory whose `SKILL.md` has YAML frontmatter and a free-form Markdown body.

| Field | | Constraint |
| --- | --- | --- |
| `name` | required | 1-64 chars, lowercase `a-z0-9` and single hyphens, none leading or trailing, matches the directory name |
| `description` | required | 1-1024 chars; check after every edit |
| `license` | optional | licence name or bundled terms file |
| `compatibility` | optional | <=500 chars, only for needs the environment may lack: product, system package, network access |
| `metadata` | optional | string-to-string map for anything outside the spec |
| `allowed-tools` | optional | space-separated pre-approved tools, e.g. `Bash(git:*) Read`; experimental, support varies |

Keep name and description to ~100 tokens, and the body under 500 lines and 5k tokens. Put everything else behind pointers: `scripts/` for executables, `references/` for on-demand docs, `assets/` for templates and data. Point by relative path from the skill root, one level deep. Check frontmatter and naming with `skills-ref validate ./<skill>`.

## Scripts

Put a command that must be right first try, or logic the agent keeps rebuilding across runs, in `scripts/` as a tested file. Keep a couple of flags around an existing tool inline.

- Name bundled scripts in the body.
- Call them through their interpreter (`bash scripts/check.sh`), since packaging can strip the executable bit.
- Pin versions of anything fetched at run time (`npx eslint@9`, `uvx ruff@0.8.0`).
- State runtime prerequisites in `compatibility`.
