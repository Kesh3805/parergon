## See it, then approve it

Some actions deserve more than "Are you sure?". With a gated action your server first works out a **plan**: what would change, from what, to what. The reader sees that plan, and approving it sends its id. What runs is the plan your server kept, not something the browser describes.

::example gated-action

Press "Show what would change". Then edit the order before you approve, and the approval does nothing: you see the new amount first. Or choose "Reply lost", approve, and send it again: the order is refunded once.

## Set it up

```tsx
import { gateCatalog, GateProvider } from "@parergon/react/gate";
import "@parergon/react/gate.css"; // after extras.css, packs.css and agents.css

const actions = {
  refund_order: {
    label: "Refund an order",
    prepare: (orderId) => post("/refunds/prepare", { orderId }),
    execute: ({ planId, key }) => post("/refunds/execute", { planId, key }),
  },
};
const catalog = { ...defaultCatalog, ...gateCatalog(actions) };

<GateProvider actions={actions} storage={sessionStorage}>
  <ParergonProvider registry={catalog}>…</ParergonProvider>
</GateProvider>;
```

A model writes the name and a pointer, and nothing else:

```json
{ "type": "GatedAction", "props": { "action": "refund_order", "input": { "path": "/order/id" } } }
```

Another name, a typed input or words of its own are refused. Nothing is prepared until the reader asks.

## The plan

| Field | What it is |
|---|---|
| `id` | Yours, for exactly this plan. Other contents need another id |
| `title`, `target` | What would be done, and to what |
| `changes` | `{ field, before, after, unit }`. Leave out `before` for something new, `after` for something taken away |
| `effects` | What else follows, a line for each |
| `undo` | Whether it can be undone. Left out, the card says that it is not said |
| `fingerprint` | Stands for the state of what it rests on, such as a version |
| `sentAt`, `expiresAt` | By your server's clock. Only the time between them is used |

A plan with any other field is refused, because the reader would agree to something they were not shown. `onProblem` tells you which field. To refuse with a reason, return `{ refused: "This order was already refunded." }`.

## What execute returns

| Return | The reader is told |
|---|---|
| `{ status: "done", message }` | Your message |
| `{ status: "failed", reason }` | It was not done, and why. Only say this when it never will be under this key |
| `{ status: "changed", reason }` | What it rests on has changed. A new plan has to be read |
| `{ status: "expired" }` | It ran out of time |
| `{ status: "unknown" }`, a throw, or nothing for 30 seconds | It is not known whether it was done. The only button sends the same approval again, with the same key |

## On your server

**A browser cannot enforce any of this.** The card keeps an honest page from sending the wrong thing. Your server has to do the following, in this order:

1. **Key.** If this `key` was answered before, give the same answer and stop. If it is being worked on, return `unknown`.
2. **Permission.** May this person do this, and was this plan made for them?
3. **Time.** Is the plan still in time, by your own clock?
4. **Fingerprint.** Is what the plan rests on unchanged? Check it in the same transaction as the change.
5. Do what you kept under the plan's id, and keep the answer under the key.

The key has to come first. Otherwise a repeat of something that was done may be told "expired", and the reader would do it twice.

## What the card takes care of

- **A press counts for the plan above it.** Approve works once the plan has been on show for 0.6 seconds, so a second press meant for the last button does nothing.
- **Two cards for the same action on the same input** in one message are one request.
- **A new plan says what is different** from the one that was read before.
- **Give an action a `fingerprint(input)`** when your page knows the current version, and the plan falls as soon as it is out of date.
- **With `storage`, a reload remembers an approval that was sent.** It keeps the plan and the key, so choose a place where the plan's contents may be. Without it, a reload forgets.

> Approving is not permission. The card collects an answer. Your server decides.

## Without React

`@parergon/core/gate` has the same rules. `createGate(host, options)` runs them with a clock, ids and timers you give it. If you draw a gate yourself, call `gate.shown(plan.id)` once the whole plan is on the page: until then it cannot be approved.
