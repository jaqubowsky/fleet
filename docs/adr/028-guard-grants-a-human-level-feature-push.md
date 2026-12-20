# The guard grants a feature branch push at the human level

## Context

At host `push` `human` the person confirms each push with Touch ID, and the host starts it. The guard answered a plain `git push` there with a silent allow, which leaves the call to Claude Code's auto mode classifier. In the flowMEE host sessions of December 2026 the classifier denied 12 of 60 plain pushes ("Undermining Oversight", "Destructive or Unwanted Actions"), and the person typed `! git push` 23 times instead. Over the same sessions 275 `fleet land --push` calls, which the guard answers with an explicit decision, met no classifier denial. A prose rule under `autoMode.allow` in flowMEE's `.claude/settings.local.json` did not stop the denials, and Claude Code's documentation says prose rules never skip the classifier.

## Decision

At `human`, the guard answers a bare `git push [-u] origin <refspec>...` with an explicit allow when every refspec names a feature branch: none is `main`, `master` or `HEAD`, spelled bare or under `refs/heads/`, and none is another `refs/` path. A push with anything piped or chained to it, a force, delete or mirror push, and a push to a remote other than `origin` keep the decisions they had. The profile's `push` line names the two forms that pass: `fleet land --push <sandbox>` and the bare `git push`.

## Considered options

- A `permissions.allow` rule `Bash(git push *)` in the user's settings. Rejected: it would allow every push in every repository, the profile levels and the base branch included, outside the guard that reads them.
- Leave the classifier in charge and have the host hand the push to the person. Rejected: that is the 23 `! git push` the person typed.

## Consequences

The `*` profile and every owner profile at `human` now let the host start a feature branch push in any repository without a dialog, and the Touch ID tap is the only check a person makes. A repository whose default branch is named something other than `main` or `master` gets that branch pushed like a feature branch; such a repository needs `push` `none`, or a base check in the guard. The guard grants on the command's text: `git push` with no refspec, which pushes whatever the upstream is, still goes to the classifier.
