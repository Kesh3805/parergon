## Send events

A store takes events and works out the message. `ParergonMessage` draws it. Press the button to see this one again.

::example streaming

| Event | What it carries |
|---|---|
| `message.start` | The message's data, from your server |
| `text.delta` | The next piece of Markdown |
| `surface.snapshot` | A whole plan |
| `surface.patch` | A change to a plan |
| `data.patch` | A change to the data |
| `message.end` | The answer is finished, or failed |

Give the store the same `registry` you give the provider, with your action names and `url` rules as `policy`. It checks events as they arrive. If you forget the registry, the provider checks the plan before drawing it. If you forget the action names, every plan with a button is refused.

> Data in a stream is trusted as your server's. Do not copy a model's numbers into `message.start` or `data.patch`.

## Connect your server

Parergon does not care how events travel. This reads one JSON event per line:

::code transport.ts

## Change data afterwards

Use `setData` when you have the new data, or `data.patch` in a stream. Only digits that changed will roll, rows in a `Ranking` travel to their new places, and a figure never counts through values that were not real.

::example live-data

## Use your own events

An app that has a stream of its own can keep it. `createFeed` needs to know which answer an event belongs to, its number in it, and what it changes:

```tsx
import { changeRows, createFeed } from "@parergon/react/feed";

const feed = createFeed<MyEvent, { text: string; loads: readonly Load[] }>({
  place: (event) => ({ id: event.answerId, revision: event.revision, seq: event.seq }),
  start: { text: "", loads: [] },
  apply: (now, event) => {
    if (event.type === "text") return { text: (now.text ?? "") + event.delta };
    if (event.type === "loads") return { loads: event.loads };
    return now.loads ? { loads: changeRows(now.loads, "id", event) } : {};
  },
  isLast: (event) => event.type === "done",
});

setAnswers((answers) => feed.add(answers, event));
```

Events count from 1 within each revision. One that comes twice is applied once, and one that comes early is applied again in its turn, so the answer ends the same whatever the order. A newer revision replaces an answer part by part: the old rows stay until the new ones arrive, and nothing from an older revision comes back. `complete` is true when the last event and all before it are there. To resume after a break, send the events again: those already applied change nothing.

[A grid that changes while it is read](/workspace) shows the rest.

## When events are lost

`seq` counts up from 0 within a stream.

- A **repeat** is ignored.
- A **gap** waits. Later events are held until the missing one comes.
- If too many are held, the message asks for a fresh start: `message.stream` becomes `resync-required` and the reader sees "Reconnecting…". Fetch the whole message from your server, with `status: "streaming"` if more is coming, and call `store.resync(message, { s1: nextSeq })`.
- If the **connection dies**, no event says so. Send one yourself, on a stream of its own so that its place in line is certain: `store.dispatch({ v: 1, messageId, streamId: "client", seq: 0, type: "message.end", status: "error" })`. What arrived stays on the page.

## The order inside a plan

Send a component before its parent, or with it. A new `surface.snapshot` of the same plan needs a higher `revision`. A new answer needs a new `messageId`: an id whose answer has ended takes no more events.

## Turn motion down

Components settle in as they arrive, and charts draw themselves once. Someone who asks their system for less motion gets none of it. To switch it off for everyone, use `<ParergonProvider motion="none">`.

## Sources, with a planned answer

`descriptors` carry your sources. In the default mode they also make an automatic answer while no plan has arrived, which the plan then replaces. Set `mode="planned"` to wait for the plan.
