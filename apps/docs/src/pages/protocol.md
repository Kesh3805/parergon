## Events

Every event carries where it belongs: `v: 1`, `messageId`, `streamId` and `seq`, which counts up from 0 within its stream.

| Type | Fields |
|---|---|
| `message.start` | `data?`, `annotations?` |
| `text.delta` | `partId`, `delta` |
| `surface.snapshot` | `surface` |
| `surface.patch` | `surfaceId`, `baseRevision`, `ops`, `dataOps?` |
| `data.patch` | `ops`, `baseDataRevision?` |
| `message.end` | `status?` (`complete` or `error`), `error?` |

Nothing from a stream is accepted after `message.end`. Your own code can still change the message through the store.

## Surfaces

A plan is called a surface. It is a flat list of nodes that name their children, which makes it easy to change one.

```json
{
  "id": "sales",
  "revision": 0,
  "rootId": "card",
  "nodes": {
    "card": { "id": "card", "type": "Card", "props": {}, "children": ["total"] },
    "total": { "id": "total", "type": "Kpi", "props": { "label": "Revenue", "unit": "USD", "value": { "path": "/revenue" } } }
  }
}
```

The nodes must form a tree: one root, one parent each, no loops. While a message is streaming, a node may wait for a parent that has not arrived.

## Changes

A `surface.patch` says which revision it was written for. If the plan has moved on, the patch is refused rather than applied to the wrong thing.

| `ops` | Effect |
|---|---|
| `{ "op": "upsert", "node": … }` | Adds or replaces a node |
| `{ "op": "remove", "id": … }` | Removes a node |
| `{ "op": "setRoot", "id": … }` | Changes the root |

Data changes use `add`, `replace`, `remove` and `test` from [JSON Patch](https://www.rfc-editor.org/rfc/rfc6902). `move` and `copy` are left out. Either the whole list applies or none of it does.

## References

| Written as | Means |
|---|---|
| `{ "path": "/total" }` | A value in your data, with an optional `pipe` |
| `{ "state": "quarter" }` | A control's choice, in filters and action payloads |
| `{ "action": "change_plan", "payload": { … } }` | One of your registered actions |

## Limits

A plan over a limit is refused before it is drawn. Change them with `createEngineStore({ limits })`. A message passed as `message`, without a store, always has these.

::limits

## Diagnostics

Each has a `code`, a `severity`, a `message` and where it happened. They never contain values from your data, so they are safe to log.

| Codes that start with | Are about |
|---|---|
| `event`, `stream`, `text` | The stream: not valid, repeated, late, too much held back |
| `surface`, `node`, `component` | The plan: loops, missing parts, unknown components, too large |
| `props`, `binding` | A prop of the wrong shape, or a typed value where a pointer is required |
| `url`, `action` | A link or an action that is not allowed, or an action that failed |
| `data`, `value` | A change that did not apply, or a pointer to nothing |
| `a2ui` | What an A2UI agent sent and did not get |
| `agui` | Events from an AG-UI agent that were refused, ignored or not trusted |
| `host`, `render` | Your own input was not valid, or a component threw |

The [Studio](https://parergon.ostriumlabs.org/studio/) shows all of this for real answers, event by event.
