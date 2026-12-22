---
name: pr
description: 'Writing a pull request title and body. Use when a pull request is opened, and when a later round changes what its body says.'
---

# Pull request body

The reader has only the diff and this body. Use the repository's own terms, from its glossary, `CONTEXT.md` or `GLOSSARY.md`.

## Template

```markdown
[ABC-123](https://linear.app/<workspace>/issue/ABC-123)

## Summary

<one or two sentences, then the visual>

## Evidence

- **Before:** <the failing test and its assertion, or the number measured>
  **After:** <the same test passing, or the same number measured again>

## Merge danger

**Door:** <one-way or two-way>, <why, in one line>

**Blast radius:** <one word>, <who or what breaks if this is wrong>

- <what this does not fix, one line each>
- <each review finding left open, one line each>
```

## Tracker issue

If the ticket gives no URL, write the bare identifier. With no tracker issue, omit the line.

Use a closing keyword such as `Closes` or `Fixes` only where the repository's merged pull requests already do.

## Summary

Put the smallest clarifying visual next to the sentence it supports. Give independent changes in separate commits their own bullets, each naming the commit, with its own visual.

Default to a `diff` sketch of only the calls, files, props and states that matter. When that hides the point, use:

- pseudocode for a mostly new algorithm
- the whole block, when omitted context would hide ownership or order
- a Mermaid `sequenceDiagram` for call order between several parts

## Evidence

Each item is a check the reviewer can read in the diff or repeat:

1. A test that failed before and passes after: its name, file, and assertion in one line or pseudocode.
2. A number measured before and after on the same workload, stating what and where in the same line.
3. A screenshot, only where the environment can attach one to GitHub. Otherwise, one line saying what was checked in the running app.

Write paths relative to the repository root. Every link must open for a GitHub reader.

Keep gate output, suite counts, compiler diagnostic counts, baseline attribution and run mechanics in `review.md` and the closing message, unless the reviewer will meet them on GitHub.

## Merge danger

The door is one-way when a revert cannot undo the merge: data dropped or rewritten, a message sent, an external contract changed, or data written in a shape the old code cannot read.

The blast radius names the widest thing that breaks, then who meets it.

Below, give one line to each:

- what the change does not fix, including a reported problem it does not explain
- review finding left open, with the reason
- CI check that also fails on the base, named as such
- what was not verified

## Title

Follow the form of merged pull requests: `gh pr list --repo <owner>/<repo> --state merged --limit 10 --json title`. Name the effect for the person who meets it, not the mechanism, with any measured number: `perf(server): cut websocket frame size by 70% with compression`.

## Sending it

Write the body to a file outside the working tree. Run `gh pr create --title '<title>' --body-file <file>`.

When a later round changes what the body says, rewrite it whole against the new head. The pull request round sends it with its `gh api -X PATCH` call. Keep any bot block between HTML comment markers unchanged, after the template's sections.
