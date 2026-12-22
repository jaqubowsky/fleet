# Gate failures

## Whose failure it is

Attribute each failure by name. A failure is the base's only if that test fails in a finished base run with the same command, config, lockfile and generated inputs.

`runbook/gate-base/<base sha7>.md` holds one line per command: exit code, failing test names, counts per file, log path. A line also counts on later base commits touching nothing the test imports, even indirectly.

Container-caused failures, identical on two base commits with a named cause, go in `runbook/gate-base/container-<image stamp sha7>-<lockfile sha7>.md` (`logs/image-stamp`, lockfile via `git hash-object`). While both match, they count on any base commit.

For an unlisted failure, run only that test file on the base and add its line: in this checkout while clean at the base commit, otherwise in `base-worktree <base-commit>` (builds `/tmp/base` with deps and env files linked). Generated code and build output stay the base's own: generate and build there first, as the runbook does.

## A process killed with exit 137

Stop everything else the task started, app included, then cap node heap at three quarters of `free -m` available memory. If it still dies, record it in `runbook/gotchas.md` as not runnable here, with its memory, and once in the closing message's open questions. Never rerun it without more memory; name it as not run.

## Services

If `docker info` fails, add that, the image rebuild and fresh container to those questions.

Start only test services, by `$FLEET_ARTIFACTS/runbook/run.md`, the compose file or the project's native runbook. A service that still refuses a connection (`ECONNREFUSED`, timeout) after its healthcheck wait blocks the run on its name. Keep services and app up between turns.
