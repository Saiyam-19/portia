# Journey: rehearsal notes

**What it is.** Inflight's features journey (inflight.co, read with `rea`: frame → spring dock → nearest-row rail → dark hand-off), rebuilt for Berthwise. It is mounted inside the Agents section, after the "Every tariff, one question away" headline and its orbit, where the harbour chat rail used to be. The orbit tiles now fold in, centred, behind the journey's frame (`[data-orbit-target]`). The FAQ stays where it was.

**Golds copied.** `ai-cards` (a thread with cards kept as the record), `story` (related objects with rolling totals), `payout-flow` (slow overlapping arrivals and a payoff that holds).

**Changed from the golds / first cut**
- The app is a laptop-size window, not a side panel: an icon rail, the conversation, and an Estimate/Proforma pane. It is `min(884px, …)` × `min(640px, 100svh − 128px)`, and the rows' text sits on the left.
- The pinned layout needs at least 1200 × 600 with motion allowed. Anything smaller, or reduced motion, gets the stacked layout.
- The dark room fills the viewport, as Inflight's does. An inset version was tried and rejected.
- The site nav is centred by auto margins (`globals.css`, `.nav-main`), like `.nav-mobile` already was. Its CSS `translate: -50%` was folded into pixels by gsap's entrance tween, which left centring to a rounding heuristic.
- In `kit/Count`, each digit window is sized to its figure, because DM Sans has no tabular figures (measured). The strip is now 13 decades instead of 3, because a total updated faster than it settles ran off the strip.

**Filmed** at 1440×900 and 1280×800 against the dev server at :4107:
- the orbit closing and the frame entering;
- the lo-fi skeleton and arrow, then the dock;
- each rail step: nomination, priced, compare, proforma tab;
- the room growing and cards flying;
- the proforma working, then done (Ready, ₹4,04,722, "Every line matches its clause").

The done state was also filmed at 1280×720. The stacked layout was filmed at 1024×768 and 390×844, with the proforma finished. There were no page errors.

**Not checked**
- Mid-spring frames of the dock, frame by frame.
- Reduced motion on a real device; only the CSS path was read.
- Safari and Firefox.
- Windows between 1024 and 1199 wide on a real laptop. These get the stacked layout by design.
- The stageshow `--gate` film checks were not run. This is a scroll-driven page section, not a stage demo.
