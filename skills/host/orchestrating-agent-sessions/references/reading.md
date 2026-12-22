# Reading a task

Read the one source that answers the question.

- Status, or who is needed: the last closing message, from the wake or `{{cli}} peek`.
- This minute: `{{cli}} peek`.
- History: container `git log`; each turn's closing message in `logs/sessions/`.
- Commits: `{{cli}} ls` for each repo's branch, dirty count and full SHA; `repositories.json` for base and branch. In the host repo, `refs/fleet/<sandbox>/<repo>/landed` is the container head last landed; `git log <base>..<branch>` shows history after land.
- Analysis: `analysis.md`.
- Review: `review.md`; `Range:` is what it covered.
- Checks: the closing message's table.
- PR: GitHub and the last closing message.
- Current look: the newest `<task dir>/browser/<run-id>/report.md`, beside its screenshots and video.
- Planned look: open `<task dir>/mockup/index.html#<slug>` on the Mac; the slug is in the closing message; steer back the user's pick.
- Failure details: the `logs/` file these name.

Writes stay in each private clone until `{{cli}} land`. Additional clones' git dirs are under the primary's `.git/fleet-repos/`.

These mounts share the host's absolute path and outlive the container:

- `$FLEET_ARTIFACTS`: the primary's `~/.fleet/tasks/<repo>`, with task directories and `runbook/`.
- `$FLEET_CACHE`: expensive rebuilds.
- Other repositories' `~/.fleet/tasks/<repo>/runbook`, writable.
