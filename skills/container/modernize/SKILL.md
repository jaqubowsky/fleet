---
name: modernize
description: 'Bringing an old pull request up to date with its base, or recommending it be closed. Use when the order says to modernize or refresh a pull request that fell behind its base.'
---

# Modernize a pull request

A clean rebase proves the commits apply, not that the pull request still belongs in the product: decide that first. Write everything into `modernize.md` where your seat keeps outputs.

First, if `git rev-parse origin/<base>` differs from `gh api repos/<owner>/<repo>/branches/<base> --jq .commit.sha`, the checkout behind `origin` owes a fetch: report the stale base and stop.

## 1. The goal

Read the whole pull request: its commits, full diff against the merge base, review threads, linked issue, and `gh api repos/<owner>/<repo>/pulls/<number> --jq '{title, body, state, base: .base.ref, head: .head.sha, author: .user.login}'`. Record the head SHA, `git merge-base origin/<base> <head>` and its smallest goal.

## 2. What moved on the base

Read `git log --oneline <merge-base>..origin/<base>`, again with `-- <files>`, and `gh pr list --repo <owner>/<repo> --state all --search '<term>'`.

Cite a commit, pull request or empty search on whether the problem is solved, an interface changed, code was deliberately removed, or landing would restore or duplicate behaviour.

## 3. The disposition

- **MODERNIZE**: goal and implementation hold. Run step 4.
- **REWORK**: only the goal holds. Name the smallest rewrite and stop unless the order asks for it.
- **CLOSE**: obsolete or not worth its upkeep. Only the user's word closes it.

Age and the work already in a pull request are no evidence either way.

## 4. The rebase

The order authorizes the rebase. The forced push follows your seat's push permission.

1. `git branch modernize-before <head>`
2. `git rebase origin/<base>`. If a conflict shows product disagreement, return to step 3 as REWORK.
3. `git range-diff <merge-base>..modernize-before origin/<base>..HEAD`. Done when every commit pairs with its old self and each change inside a pair is a conflict resolution you can name.
4. Run once: touched files' slice tests and every test importing them.

## Closing message

Give the disposition and reason in one line, then relevant commits and pull requests, conflicts in meaning or none, range-diff result and checks in the container's check table, push status and pull request link.
