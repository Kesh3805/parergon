A run tells what an assistant is doing apart from what it writes. The places for charts and figures are held at their final size before the data arrives. The work shows while it happens and folds into one line when it is done, keeping any retry. The prose says where each artifact goes.

::example runs

## Events

| Event | What it carries |
|---|---|
| `run.start` | The start of a run, at `seq` 0 |
| `artifact.reserved` | A place: its id, its kind, and the size it will have |
| `artifact.hydrated` | What fills it: a plan, your data, where the data came from, and a revision that only rises |
| `artifact.failed` | A place that could not be filled, and why |
| `step.attempt` | One try at one step. Every try is kept |
| `run.reset` | Throw away this turn and start again |
| `run.end` | Finished: `complete`, `incomplete`, `error` or `cancelled` |

Events may arrive late, twice or out of order; they apply in `seq` order and a repeat changes nothing. A place still waiting when the run ends says the part never arrived. A step that failed and then worked is shown as recovered.

## Place artifacts in the prose

Write `[[artifact:<id>]]` where an artifact belongs. An anchor that is still being written is held back, and an anchor to nothing is left out. Artifacts nobody anchored come after the prose.

## Typed artifacts

`compileArtifact` turns a metric, a series or a table into an ordinary plan, so it passes the same checks. A hydrated plan that types its own figure instead of reading your data is refused, and the place says so.

## Pick up after a reload

`serializeRun` gives a snapshot: what a reader sees and the last `seq`. `hydrateRun` checks it again before trusting it, and `resumeAfter` tells your server where to continue. A resumed run ends where a full replay ends.

```ts
import { createRunStore, ParergonRun, useRun } from "@parergon/react/runs";
import "@parergon/react/runs.css";

const store = createRunStore({ registry });
source.onmessage = (e) => store.push(JSON.parse(e.data));
```

Not measured yet: layout shift over a real run in a browser, and a real model writing anchors.
