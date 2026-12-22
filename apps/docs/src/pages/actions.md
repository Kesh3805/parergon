## Register an action

An answer can name an action. It cannot define one. Your app registers what exists, and the answer may only ask for those.

::example actions

Try it. You write the question and the reply. Between them, the button says it is working.

| Field | What it does |
|---|---|
| `handler` | Does the work. What you return as `{ message }` is shown. Throw an `Error` and its message is shown instead |
| `schema` | Checks the payload before your handler is called. Without one, any payload reaches it |
| `confirm` | A question to ask first, or a function that writes it from the payload. A fixed question is shown with the payload under it, since the answer wrote that. Throw here to refuse, with a reason |

## If something changes while the question is open

The payload is fixed when the question appears. If a slider moves while the question is open, the question closes, because it would no longer be about the same thing. A second press while the first is being sent does nothing.

`handler` also gets an `actionId`, new for each attempt. Send it to your server so a repeated request can be recognised.

> Check permission on your server. The question helps the reader. It does not prove they are allowed.

## When it cannot be taken back

For a refund or a deletion, a question written in the browser is not enough: the record may have changed since it was read, and a lost reply may tempt someone to send it twice. [Gated actions](/gated-actions) have your server prepare a plan first, and carry out only that plan.

## Give the store the names

If you stream, pass the names to the store as well, so it can refuse unknown ones as they arrive:

```ts
createEngineStore({ registry, policy: { actions: Object.keys(actions) } });
```
