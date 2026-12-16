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

Give the store the same `registry` you give the provider, and your action names as `policy`. It checks events as they arrive. If you forget, the provider checks them before drawing, so a missing option never turns the checks off.

> Data in a stream is trusted as your server's. Do not copy a model's numbers into `message.start` or `data.patch`.

## Connect your server

Parergon does not care how events travel. This reads one JSON event per line:

::code transport.ts

## Change data afterwards

Use `setData` when you have the new data, or `data.patch` in a stream. Only digits that changed will roll, rows travel to their new places, and a figure never counts through values that were not real.

::example live-data

## When events are lost

`seq` counts up from 0 within a stream.

- A **repeat** is ignored.
- A **gap** waits. Later events are held until the missing one comes.
- If too many are held, the message asks for a fresh start: `message.stream` becomes `resync-required` and the reader sees "Reconnecting…". Fetch the whole message from your server and call `store.resync(message, { s1: nextSeq })`.

## Make it calm

Components settle in as they arrive, and charts draw themselves once. Someone who asks their system for less motion gets none of it. To switch it off for everyone, use `<ParergonProvider motion="none">`.
