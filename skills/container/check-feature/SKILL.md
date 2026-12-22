---
name: check-feature
description: 'Walk the criteria of a finished change, and the neighbours of each seam it modified, through the running app in a browser, one screenshot each. Use when a change a user sees is verified in a browser, or the user asks what a change broke beside it.'
compatibility: Requires a container that can start the project's app, plus playwright-cli for the browser session and base-worktree
---

# Check feature

A change with no screen returns `not-applicable`. A video is a separate walk. A later change makes the walk stale.

## Process

1. **Criteria.** List every browser-observable criterion from the ticket's acceptance criteria, user amendments, the analysis and the full task diff against the base. Add:
   - page-scroll and internal-scroll states for required actions when scrolling layout changes
   - for every seam modified from the base (function, route, query, schema, shared component, config value), one criterion per neighbour a user can reach in the browser, found by grep
   - for each control the change adds or alters, a keyboard criterion: Tab reaches it in visual order with a visible focus, Enter or Space works it, a dialog it opens closes on Escape
   - when the diff renders user data, the worst cases the task reaches: a long value, an empty, a single and a large collection, at the real container width

2. **App.** Start it, prove the checkout and claim a session: [browser.md](references/browser.md). Log in as the runbook says. Walk the screens of that app, through its API and data; a page built for the audit closes no criterion.

3. **Walk.** Drive every criterion through the device (`click`, `fill`, `press`, `page.mouse`), never setting state from `eval`. When the diff adds or changes the screen that creates a criterion's starting state, create that state there first; if the screen cannot, the criterion is `failed`. A criterion passes on the change the page shows, never on a command reporting success. A required action that cannot be completed is `failed`, even if another action works. Read colours with `getComputedStyle` in `eval`. Give each criterion a verdict and a screenshot read against it:
   - `passed`
   - `failed`, with expected, actual and evidence; continue the walk
   - `not-implemented`
   - `coverage-gap`: no control this browser can drive, or missing populated sibling data
   - `unreachable`: the run stopped before it

   Walk a failed neighbour again on the base: `base-worktree <merge-base>` prints a detached checkout with `node_modules` and `.env` linked. Start the app there on the runbook's second-build port. It is `regressed` if it works there, else `pre-existing`.

   Only findings outside the cumulative criteria are incidental.

4. **Report.** Write `browser/<run-id>/report.md` from [report.md](references/report.md), screenshots beside it, where your seat's rules keep outputs, else where the user names. Tick `passed` criteria in the task's list, beside their screenshot paths. List every criterion and cite only existing files.

5. **Cleanup** as [browser.md](references/browser.md) says, the base's build included. End with the run's verdict and the report's absolute path.
