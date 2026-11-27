# Show a container's pull request in the Agents pane

## Status

Accepted. Narrows the pull request line of [007](007-state-from-agent-status.md): `fleet ls` and the wake still read none.

## Context

The person wanted to see, in Herdr app's Agents pane, which pull request each container's agent had opened, and to open it from there. Asking GitHub from the host for each container's branch would cost one request per container per check, and it would bring back the pull request reads 007 removed. A Herdr app mod can read files on the host, and the container's task directory is on the host. The shipped `agents` mod draws each row from the tab's name and the agent's status and has no place for data of its own; shipped mods are read-only.

## Decision

For pi and Claude alike, the tool hook of each agent in the container adds the number and URL to the list in `logs/pull-request.json`, once per URL, when a command containing `gh pr create` prints a `https://github.com/<owner>/<repo>/pull/<n>` URL: Claude's `PostToolUse` hook reads it from `stdout`, pi's `tool_result` handler from the result text. When that output holds no such URL, as when a trailing `| tail` cut it below the hints newer `gh` prints after it, the hook asks `gh pr view --json url` for the branch's pull request in the directory the command `cd`'d into, else the hook's working directory, and records that URL the same way. The `fleet` layout's sidebar shows `fleet-agents`, a clone of the shipped `agents` mod made with `mod.clone`. Every 15 seconds it reads that file for each terminal that carries a `fleet.task` label. In the row of that terminal's agent it shows one pill per entry, only for a URL of exactly that shape whose number is a positive whole number equal to the entry's `number`, and a click opens that URL. One pull request reads `PR #<n>`; several read `#<n>` each, with the repository in the tooltip. It drops anything else, because the container writes the file. A file holding one object, as containers built before the list wrote it, reads as a list of one. A stopped container has no terminal, so the same 15-second read also runs `sbx ls --json` and lists each stopped sandbox with a workspace under `~/.fleet/tasks/<repo>` in a Stopped section, with the pill from `~/.fleet/tasks/<repo>/<sandbox>/logs/pull-request.json`. A right press on a container's row opens a menu that runs `fleet stop` or `fleet down` for a running container, and `fleet start` or `fleet down` for a stopped one, then posts a notification with the outcome or the command's last output line. When `fleet down` refuses because of uncommitted or unlanded work, a modal dialog shows its refusal line, and only the person's "Close and discard" runs `fleet down --force`.

## Consequences

The Agents pane shows every pull request the container's agent opened with `gh pr create`. It does not show a pull request opened by hand or from the host, or whether that pull request was merged or closed. Herdr app never updates the clone, so a change to the shipped `agents` mod reaches `fleet-agents` only when the harness copies it by hand; its `mod.json` records the version it was cloned from. The hooks reach a container only after `fleet build` and a new container; the pill reaches every tab as soon as the harness checkout has it.
