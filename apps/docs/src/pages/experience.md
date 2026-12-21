The same answer can sit in a plain support chat or in an analytics workspace, and should not move the same way in both. Choose a profile and run it again: the events are identical, only the motion changes.

::example experience

## Profiles

| Profile | For | How it moves |
|---|---|---|
| `quiet` | The default: support chats, assistants, tools | Short fades, a mark that settles when a step is done, a held place that gives way in the same box |
| `balanced` | Productivity tools and analytics copilots | Steps rise in one after another, charts are drawn from the start of the line, sources open smoothly |
| `expressive` | Workspaces built for exploring | Longer, staggered entrances, artifacts revealed into their box |

A profile is a starting point. Set `density` (`compact`, `comfortable`, `spacious`) and `motion` (`enabled`, `durationScale` from 0.5 to 2, `reducedMotion`) on their own, and adjust single recipes.

```tsx
import { ParergonExperience } from "@parergon/react/experience";
import "@parergon/react/experience.css";

<ParergonExperience profile="quiet">
  <Chat />
  <ParergonExperience profile="expressive">
    <Workspace />
  </ParergonExperience>
</ParergonExperience>
```

The nearest boundary wins for what it sets. One rule outranks all of them: the reader's own setting. With reduced motion on, changes are instant rather than faded, whatever the profile. A boundary can turn motion down inside it, but never back on.

## Events, not animations

Components say what happened, never how it should move:

| Event | When |
|---|---|
| `message.stream` | A paragraph, heading or list first appears while the answer streams |
| `tool.start`, `tool.complete`, `tool.recover` | A step begins, finishes, or works after a failure |
| `artifact.hydrate` | A held place receives its artifact |
| `citation.expand` | Sources or details open |
| `chart.reveal`, `chart.highlight` | A chart is first drawn; a series is picked out |
| `chart.update`, `chart.morph` | New values for the same chart; bars become a line, or back |
| `chart.view` | The reader switches between the chart and its table |

Each event has a recipe: a primitive (`fade`, `rise`, `scale`, `clip`, `stroke`, `crossfade` or `none`), a duration up to 900 ms, an easing and a stagger up to 120 ms. Recipes are data. One with anything else in it, or out of bounds, is refused and the profile's own is used. A model cannot choose any of this.

## What motion never does

- It never waits for or decides anything: what is true is drawn first, then it moves.
- It never changes a figure. A line is revealed from the start of the reading direction; bars grow from their own baseline, once, on the first picture. Numbers never count through values in between, so nothing looks like a measurement rising.
- A run restored from a snapshot (`<ParergonRun history>`) does not move at all: it has already happened.

## When an answer settles

Settling is a commit, not an entrance. Finished paragraphs keep their place on the page and are never drawn again; only a block that first appears during the stream fades in, once. The caret after the last word takes no width, so when it goes no line rewraps. When the last block turns out to be a different kind of block (an unfinished list or code fence completing), that correction is immediate, never animated. Keeping the reader at the bottom of a growing answer is the host's scroll container's job: follow the stream only if they were already at the bottom.

## When many things happen at once

A run can start four steps, settle two and fill an artifact in the same moment. Each boundary has a coordinator that decides what moves, in two halves.

The planner, `planMotion`, is a pure function: the requests of one commit, the policy and what is already moving go in; a schedule of what animates, in what order and with which stagger slot, comes out. Its rules, in order:

- A later request for the same thing replaces an earlier one.
- Something asked to move while it is still moving finishes at once, then moves again.
- Motion turned down by the reader or the host is instant, whatever a recipe says.
- A run from history, or something out of view, is instant.
- At most six things move at once; the rest are simply there.

The executor plays that schedule with the Web Animations API, so any motion can be finished mid-flight, and its clock can be replaced, which makes it testable. Run steps, their marks and artifacts go through it inside a `ParergonExperience`; outside one they keep their built-in motion.

```ts
import { planMotion } from "@parergon/react/experience";

planMotion({ requests, experience, readerReduces: false, running: new Set() });
// { steps: [{ id, play: "animate", recipe, slot } | { id, play: "instant", reason }], superseded, interrupt }
```

Not built yet: morphs between chart types, which need stable ids for every data point.
