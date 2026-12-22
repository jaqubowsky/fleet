---
name: mockup
description: "Use when the order asks to see how a change, a screen, a flow or a component could look, work or behave before it is built."
---

# Mockup

Draw standalone HTML pages; change no production code. Every mockup of a task lands on one **board**, `mockup/index.html`, where your seat's rules keep outputs. Each page is live in its own **frame**. A **section** groups frames that belong together, in reading order, numbered when there are several. It is one `board({...})` call in `mockup/board.js` with its own slug and its pages in `mockup/<slug>/`. A revision replaces its own pages and edits its own calls.

1. **Scope.** Name the thing, its states and the user's job with it. Read the order the simplest way that fits; leave out any modal, page or flow it does not name. A button is alone in its frame; a page is the whole page. Name the branch: a **correction** when the order already says what to build, an **exploration** when it asks how the thing could look, work or behave.
2. **Recon.** Open the thing's current screen, then the design-system files and components it uses. Collect the parts, each with its source path, and use them unchanged: tokens, component markup with classes resolved to values, project icons as SVG, fonts as the app loads them, images, and strings from the locale the i18n setup starts in. Take an outside part only where the project has none. Every page follows {{refs.design}}.
3. **Directions.** A correction gets one direction showing the requested states. Add a second variant only for a choice the order leaves open, titled with that choice. For an exploration, write at least eight one-line directions across how the thing could look, work (what it puts first, what the user decides) and behave. A behaviour direction is an interaction rule the app has nowhere yet: what the user does, what visibly changes, what that helps them decide. Revealing a hidden detail or highlighting a selection counts as look. Keep the three that differ most, or the count the order names, at least one of them behaviour. Directions that share a structure and differ in one property are one. Title each with its idea.
4. **Build.** Copy `board/*` from this skill's directory into `mockup/`, overwriting; `mockup/board.js` is yours. Write each page as `mockup/<slug>/<page>.html` and add its sections to `mockup/board.js`. Each direction, screen and flow step is its own page with one frame; a component's kinds and states share one page, side by side. Draw every state from Scope. Each direction must pass for a native screen of this app, and variants must differ at a glance on `board.png`. Write missing copy in the app's language and voice.
5. **Look.** From the directory that holds `mockup/`, run `node <skill dir>/scripts/look.mjs <slug>...`. Add `--widths <px>,<px>` when the project overlay names served widths; the default is 320 and 768px. It writes screenshots to `mockup/<slug>/shots/` and `mockup/board.png`, and prints findings and the totals `layout`, `accessibility` and `execution`.
   - Fix `low-contrast` and `small-target` where the mockup chose the color or size. Where the design system did, leave it and name it in the hand-over.
   - Read every screenshot for a separator (`·`, `|`) opening or closing a line, a button wrapped onto its own line, dead space, and unreadable text over an image.
   - Fix and rerun, up to three passes. It passes at `layout: 0`, `execution: 0` and screenshots free of those faults. Otherwise it is unresolved: name each remaining finding as introduced by the proposal or already on the unchanged screen.
   - Look, its screenshots and the frames your rules ask you to open are the whole check. The project's proof for a changed screen belongs to the build.
6. **Hand over.** Reply in a few lines: what the board shows, passed or unresolved with findings left, the choice left open, and the absolute path to `mockup/index.html`. Then end the turn.

## Craft

- Use real imagery whose file name or content entry shows the subject; look at it first
- Controls inside the thing work as in the app. Those leading out show hover and focus and go nowhere
- Every word on a page belongs to the design; the page says nothing about itself
- Take names, numbers and listings from the project's seed or content data where it has them

## Gotchas

- Each page has its own `<!doctype html>`, `<meta charset="utf-8">` and viewport meta. Load parts by absolute path or from Google Fonts; inline everything else
- Put `data-clip` on an element that clips by design
- Pages reach their complete look within 600 ms of load. Motion plays once and settles; only an indicator the app loops, such as a spinner, loops

## Shape

`mockup/board.js`, one call per section:

```js
board({
  slug: "export-button",
  title: "Export button on the orders list",
  frames: [
    {
      id: "B",
      file: "B.html",
      title: "/orders: a labelled export button leads the toolbar",
      play: [{ name: "open", steps: [{ click: "#export" }] }],
    },
  ],
});
```

Each frame `title` opens with its route. Frames open at 1440×900; `size: { w, h }` sets the thing's own smaller size or a size the order names. Each `play` run starts from a fresh load and is screenshotted after its last step: `click`, `hover` (selector), `fill` (`[selector, text]`), `press` (key), `drag` (`[selector, dx, dy]`), `wait` (ms), `eval` (JS). Give each Scope state that needs interaction one run.
