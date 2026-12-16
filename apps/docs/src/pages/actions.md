## Register an action

An answer can name an action. It cannot define one. Your app registers what exists, and the answer may only ask for those.

::example actions

Try it: the question is yours, so is the reply, and the button says what it is doing in between.

| Field | What it does |
|---|---|
| `handler` | Does the work. What you return as `{ message }` is shown. Throw an `Error` and its message is shown instead |
| `schema` | Checks the payload before your handler is called |
| `confirm` | A question to ask first, or a function that writes it from the payload. Throw here to refuse, with a reason |

## What is sent is what was agreed

The payload is fixed when the question appears. If a slider moves while the question is open, the question closes, because it would no longer be about the same thing. A second press while the first is being sent does nothing.

`handler` also gets an `actionId`, new for each attempt. Send it to your server so a repeated request can be recognised.

> Check permission on your server. A question on screen is courtesy, not security.

## Give the store the names

If you stream, pass the names to the store as well, so it can refuse unknown ones as they arrive:

```ts
createEngineStore({ registry, policy: { actions: Object.keys(actions) } });
```
