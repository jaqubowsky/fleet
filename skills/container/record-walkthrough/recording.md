# Recording a flow

A video is one replay of the settled flow, recorded after the walk that found the locators. The installed `playwright-cli` skill's video reference has the overlay API and flags.

Note locators while walking, then write the flow as a file and run it with `run-code --filename`. In it:

- Call `page.screencast.start({ path, size })` with the audit's viewport as `size`.
- Type with `pressSequentially(value, { delay })` and hold each result with `waitForTimeout`.
- Call `showChapter` per criterion, with its id.
- Before each action, scroll the target into view, read its bounding box, then call `showOverlay` on it. Overlays do not block clicks.
- Remove an overlay before the action that leaves the page.
- Give the highlight its own contrast. Do not dim the surroundings.

Write chapter titles and overlay labels in the audit's requested language, quoting the screen's own labels. The report stays English.

If a flow consumed the state it needed, record the walk through `video-start` with `video-show-actions` on, and say why in the report.

Check a run's first recording before keeping it, never through the page under audit:

- `ffmpeg -i <file>` prints frame size and duration. A wrong size means `screencast.start` never took it. A duration far past the flow means waiting between CLI processes: run it as one script.
- `ffmpeg -i <file> -r 1 <dir>/f%02d.png` extracts one frame per second. Look for overlays that missed their target.
