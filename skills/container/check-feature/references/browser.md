# Browser session

Shared by every browser walk and replay.

## Prove the checkout

Before startup record branch, full commit SHA, base branch, merge-base commit, `git status --porcelain` and a hash of the diff against `HEAD`. When `repositories.json` exists, do this in every listed workspace and pin each repository's name and full SHA in the report before starting services.

Name the test configuration of every service used. If any would fall back to a production env, stop. Record the launch command, its working directory and the URL that answered. A URL whose process does not run from these checkouts is a failed audit.

Use only test identities the runbook names or credentials the sandbox already holds. Credential values never enter a report or screenshot.

## Session

Load the `playwright-cli` skill before the first action. If it is missing, the run is `blocked` on a stale image. This file and the ticket override the skill's defaults on viewport and real UI actions. Read results through `--raw` and `snapshot <target>` scoped to the element.

Write `<run-dir>/cli.config.json`. It replaces the image's `PLAYWRIGHT_MCP_CONFIG` file, so keep `browserName`:

```json
{
  "outputDir": "<run-dir>/cli",
  "browser": {
    "browserName": "chromium",
    "contextOptions": { "viewport": { "width": 1920, "height": 1080 } }
  }
}
```

Claim a session before the first command, to stay off parallel agents' browsers:

```bash
export PLAYWRIGHT_CLI_SESSION=browser-<run-id>
playwright-cli --config <run-dir>/cli.config.json open <url>
```

Put the session name in `/etc/sandbox-persistent.sh`. Confirm `window.innerWidth` before the first capture.

## Driving

Target `snapshot` refs, or use `find <text>` on a page too large to snapshot. Use a `getByRole(...)` locator where a ref does not survive a re-render.

Read each click's output. `… intercepts pointer events` names the covering element and is a finding. A forced click or an event dispatched from `eval` proves nothing.

`find`, `eval` and `screenshot` do not wait. After a change, wait in `run-code` for a named condition (`waitForURL`, `waitForSelector`, a locator's `waitFor`), never a `sleep`. Defaults are 5 s per action and 30 s per navigation, also in `run-code`; pass a `timeout` for longer waits. Check absence with `count()`.

After `Target crashed`, reopen and walk the criterion again. Inside `run-code` a crash looks like a script waiting out its timeout. If it repeats in the same flow, the run is `blocked` on the environment.

## Traps

- A long `run-code` script can return empty while the page keeps running. Read the state with a separate `eval`.
- A `filechooser` handled in `run-code` makes the CLI refuse later commands until `close` and a fresh login. Put upload steps last.
- `run-code` has no `setTimeout`, `URL`, `require`, `fs` or `location`; `page.evaluate` has `setTimeout` and `URL`. Write files from the shell, use `page.url()` and `await page.waitForTimeout(ms)`, and match route URLs with a regex.
- `page.context().clearCookies()` in `run-code` hangs the CLI. Log out through the app.
- `setInputFiles` silently fails on a path with non-ASCII letters or dashes. Instead base64 the bytes into the script, and in `page.evaluate` add `new File([bytes], name, {type})` to a `DataTransfer`, assign it to `input[type=file].files` and dispatch `change`.
- Clear a React controlled input with one Backspace per character. `ControlOrMeta+a` can select nothing, and emptying without `onChange` leaves the old value active.

## Evidence

Take one screenshot per criterion, at the state that decides its verdict, saved by absolute path as `<NN>-<criterion-slug>.png` in the run directory. Scroll the state into view, `highlight <ref>` the element and capture the viewport. Use full page only when one criterion covers the whole page. For a failed criterion add the console or response showing the cause, as text. Do not record tracing or video here; a video is a replay of its own, after the walk.

Read every capture yourself before filing it, since a snapshot passes a layout that renders wrong: confirm the named state and account for everything else in the frame. Use Full HD unless the criterion needs a smaller screen; then `resize` and say so in the report.

`playwright-cli request <id>` prints session tokens. Always run `playwright-cli request <id> | grep -viE '^ *(authorization|cookie):'`.

## Runbook

Before driving a screen, read its `features/<screen>.md`. After cleanup, correct it from this run's scratch log, not memory, and add each failed action with its workaround. `gotchas.md` takes only failures no screen owns.

## Cleanup

Run `playwright-cli close` and leave the app up. Remove this run's lines with `sudo sed -i '/<pattern>/d' /etc/sandbox-persistent.sh`; plain `sed -i` fails. In every repository `git status --porcelain` must match the checkout proof. A multi-repository report names every SHA that ran. Leave publication, pushes and merges to the person.
