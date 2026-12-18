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
| `tool.start`, `tool.complete`, `tool.recover` | A step begins, finishes, or works after a failure |
| `artifact.hydrate` | A held place receives its artifact |
| `citation.expand` | Sources or details open |
| `chart.reveal`, `chart.highlight` | A chart is first drawn; a series is picked out |

Each event has a recipe: a primitive (`fade`, `rise`, `scale`, `clip`, `stroke`, `crossfade` or `none`), a duration up to 900 ms, an easing and a stagger up to 120 ms. Recipes are data. One with anything else in it, or out of bounds, is refused and the profile's own is used. A model cannot choose any of this.

## What motion never does

- It never waits for or decides anything: what is true is drawn first, then it moves.
- It never changes a figure. A chart is revealed from the start of the line; bars do not grow, so nothing looks like a measurement rising.
- A run restored from a snapshot (`<ParergonRun history>`) does not move at all: it has already happened.

Not built yet: a settle for streaming prose, morphs between chart types, and a coordinator that decides which motions may overlap.
