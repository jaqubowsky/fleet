# Design

For every screen, component and layout drawn or built, in a mockup or in production code. The project's design system, tokens, components and strings are the look and outrank everything below. The unchanged screen around the change keeps its look: a finding there is named as inherited, except an accessibility defect on an action the task requires, which stays a defect. A project with no look and no brief: ask one question that sets the direction; no answer -> build plain in one neutral palette and call it a draft without direction.

A generic screen is the failure: one that would fit any product with the logo swapped.

1. Start from the one decision the user makes on the screen. Its data leads, everything else defers. A section, card, column, chart or icon is there because that decision needs it, never because the template has one, such as four stat cards over a table, or hero plus three feature cards
2. A visual effect (gradient, blur, glow, pill, uppercase label, colored stripe, status dot) has a job on a named element: hierarchy, state or identity. One accent color, on the key action or number only. Unless the project's look or the brief asks for them, leave out a cream or beige background, a paper-grid or dot pattern, an italic or serif accent word in a headline, numbered 01/02/03 section labels, monospace labels and pill-shaped buttons
3. Labels name the thing: "Export orders", never "Get started"; a chart's title is the question it answers. Copy says what the product does
4. Production code shows real data or a visibly labelled placeholder, never an invented number, delta, testimonial or claim. Every control does what it shows; not built yet -> left out or labelled "Coming soon"
5. In production code every view with data has an empty, a loading and an error state, and first run, filtered to nothing and permission denied are three different empties, each with the action that ends it. A mockup draws the states its order names. A status is never color alone
6. Draw and test each view with the worst real values as a fixture, never as an edit to markup: the longest name the schema allows, a missing optional field, zero items, exactly one ("1 members"), a list past one screen. Wrap what identifies a thing, truncate secondary text with the full value one hover away, never truncate a number, amount or date
7. Contrast is measured: 4.5:1 for text, 3:1 for large text, component edges and the focus ring. Every control is reached by Tab with a visible focus, and a dialog closes on Escape. Text zooms to 200% without clipping
8. A project that names the widths it serves is checked at those alone. Otherwise every width from 320px up works with no sideways scroll, 600 to 1024px gets its own state, touch targets are 44×44px, every hover has a tap equivalent, and a full-height section uses `dvh`
9. Motion explains a change: `transform` and `opacity`, under 300ms, never looping without a trigger, `prefers-reduced-motion` honoured
