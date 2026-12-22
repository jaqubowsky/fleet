---
name: simplicity-pass
description: 'The pass over a branch''s whole diff before its review: comments, dead code, guards for cases that cannot happen, a rule written twice. Use in every round that wrote code, once its code is written and before its checks run.'
compatibility: Requires touched-comments
---

# Simplicity pass

## 1. The range

`git diff --merge-base origin/<base>` (the pull request's target) plus untracked files, all authors' commits included.

## 2. Tools

- `touched-comments --added origin/<base>`: delete `added` lines. Restore `changed` lines from `git show origin/<base>:<file>`, updating only branch-renamed names.
- `touched-comments --all origin/<base>`, in repositories keeping no comments: delete every line printed.
- Declared unused-code check, such as `knip`: remove findings inside the range.

What a removed comment said goes into a name, the structure or a test name. Done when `touched-comments` prints nothing and exits 0.

## 3. Five reads

Read the range once per concern, fixing every case:

1. A guard, fallback, retry or default for a case no caller, test or run reaches.
2. Dead code, which nothing reads. `git grep` the name across the repository before calling it unused.
3. The same rule, constant or shape written twice in what the range adds.
4. Code unlike the rest of its file: another pattern, naming or structure for the same job.
5. A lint or type directive the range adds, such as `eslint-disable` or `@ts-expect-error`, whose rule guards correctness: fix what it silences.

Done when every case is fixed and the changed files' tests pass again.

## Report

One block in the closing message, one line per case:

```text
simplicity pass  origin/main...HEAD + working tree
comments         --added: removed 9 lines
unreachable      early return on an already filtered match
twice            VAT rounding became roundVat
unlike           fetchEntries page loop became useInfiniteQuery, as the other lists do
```

Nothing removed: one line, `none found`.
