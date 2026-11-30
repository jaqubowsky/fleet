# 6. Smoke test

Start one sandbox per installed agent on the small repository the person named in step 2, land a commit from it and stop it. Run this step again after every `sbx` update: `fleet up` and `fleet land` both ride on sbx, and `fleet land` reads the container's branch over the git transport sbx serves. `<path>` is its clone, and `<repo>` its folder name. This shell names its seat with `FLEET_SEAT`, set to an installed agent; a host session sets it by itself. Run the lines of the agents the person installed:

```bash
export FLEET_SEAT=pi                                          # or claude
fleet build --pi     && fleet up smoke --pi --repo <path>      # with pi
fleet build --claude && fleet up smoke --claude --repo <path>  # with Claude Code
```

Person: open each Herdr app tab `up` created and send the agent "hello". A Claude sandbox answers through the forwarder of step 5 and never asks for `/login`. Then, for each sandbox started, land an empty commit from its branch `smoke` and take the sandbox down. `<sandbox>` is `pi-<repo>-smoke` or `claude-<repo>-smoke`. A repository whose profile signs asks for one Touch ID tap at `fleet land`:

```bash
fleet exec <sandbox> -- "git commit --allow-empty -m 'chore: smoke'"
fleet land <sandbox>
git -C <path> log -1 --format=%s smoke    # prints: chore: smoke
fleet down <sandbox>
git -C <path> branch -D smoke
```

## Check

Each agent answered in its tab, `git log` printed `chore: smoke` after each `fleet land`, `fleet ls` lists no sandbox afterwards, and `ls ~/.fleet/tasks/<repo>/` holds one task folder per installed agent, `pi-<repo>-smoke` and `claude-<repo>-smoke`. If `fleet up` stops on the GitHub token, step 4 is unfinished for that repository.
