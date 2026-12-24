/**
 * What each diagnostic code means and what to do about it. The type names every code in the engine, so a code that
 * is added there does not build until it is explained here. The docs, /agents/capabilities.json and the MCP endpoint read it.
 */
import type { Diagnostic } from "@parergon/core";

export interface Fix {
  readonly means: string;
  readonly fix: string;
}

export const CODES: { readonly [C in Diagnostic["code"]]: Fix } = {
  "event.invalid": { means: "An event has the wrong shape, or came where it may not.", fix: "Send the shapes in the Protocol page, one event at a time, with `v: 1`. A message opens with `message.start`." },
  "stream.duplicate": { means: "The same event came twice. The second was ignored.", fix: "Nothing to do. Repeats are safe." },
  "stream.duplicate-conflict": { means: "Two different events have the same `seq`.", fix: "Count `seq` up by one for every event of a stream, and never use a number again. Two senders need two `streamId`s." },
  "stream.stale-event": { means: "An event is older than what is already shown, so it was ignored.", fix: "Give each answer a new `messageId`, and send only newer revisions of a part." },
  "stream.buffer-overflow": { means: "Too many events are held back, waiting for one that never came.", fix: "Fetch the whole message from your server and call `store.resync(message, cursors)`." },
  "stream.resync-required": { means: "An event was dropped because the message is waiting for a fresh start.", fix: "Call `store.resync(message, cursors)`, with the next `seq` of each stream. Events are taken again after that." },
  "stream.after-end": { means: "An event came after `message.end`.", fix: "Send `message.end` last. To add to an answer that has ended, start a new message." },
  "text.too-long": { means: "The text is longer than `maxTextLength`.", fix: "Shorten the answer, or raise the limit with `createEngineStore({ limits })`." },
  "surface.invalid": { means: "A plan was refused as a whole.", fix: "Read the other diagnostics with the same `surfaceId`: they name the part that is wrong. If there are none, check `id`, `revision` and `nodes`." },
  "surface.unknown": { means: "A patch names a plan that is not in the message.", fix: "Send `surface.snapshot` before the first `surface.patch`, with the same id." },
  "surface.stale-revision": { means: "A change was written for an older version of the plan.", fix: "Read the revision the plan has now, and send the change again with that `baseRevision`. A snapshot needs a higher `revision`." },
  "surface.too-many": { means: "There are more plans or artifacts than the limit allows.", fix: "Put related components in one plan." },
  "surface.root-missing": { means: "`rootId` names a node that is not there.", fix: "Set `rootId` to a key of `nodes`." },
  "surface.dangling-child": { means: "`children` names a node that is not there.", fix: "Add the node, or take its id out of `children`." },
  "surface.multiple-parents": { means: "Two nodes list the same child.", fix: "Give each node one parent. Copy the node under a second id to show it twice." },
  "surface.cycle": { means: "A node is inside itself, or the root has a parent.", fix: "Make the nodes a tree: one root, and no way back to it." },
  "surface.too-deep": { means: "The plan is nested deeper than `maxDepth`.", fix: "Take out layers of `Stack`, `Grid` and `Card`." },
  "surface.too-many-nodes": { means: "The plan has more nodes than `maxNodes`.", fix: "Show repeated things with one `Table` or `Ranking`, not a node for each." },
  "surface.too-many-children": { means: "One node has more children than `maxChildren`.", fix: "Group the children, or show them as rows of a table." },
  "surface.orphan-staged": { means: "A node has no parent yet. It waits until the message ends.", fix: "Nothing to do, if the parent is still to come." },
  "surface.orphan-removed": { means: "A node that no parent names was removed.", fix: "Add its id to a parent's `children`, or leave the node out." },
  "node.invalid": { means: "A node has the wrong shape.", fix: "A node is `{ id, type, props, children? }`. `props` is an object and `children` is a list of ids." },
  "node.id-mismatch": { means: "A node's `id` is not its key in `nodes`.", fix: "Use the same text for both." },
  "component.unknown": { means: "The component is not in the catalog.", fix: "Use a type from the catalog, spelled as it is there. For one of your own, give the same catalog to `ParergonProvider` and to `registryFromCatalog`." },
  "component.child-not-permitted": { means: "This component does not take that child, or takes none.", fix: "Put it inside `Stack`, `Grid` or `Card`. A component's page says what it takes." },
  "props.invalid": { means: "A prop is missing, or is of the wrong type.", fix: "The message names the prop. Compare it with the component's props." },
  "props.too-deep": { means: "A prop is nested too deeply.", fix: "Put large values in `data`, and point at them with `{ path }`." },
  "props.string-too-long": { means: "A text in a prop is longer than the limit.", fix: "Shorten it, or put it in the message as text." },
  "props.async-schema": { means: "A component's schema answers later, and the engine does not wait.", fix: "Use a schema that checks at once. Take async rules out of it." },
  "binding.invalid-pointer": { means: "A `path`, a `state` key or a `pipe` is written wrongly.", fix: "A path starts with `/` and counts rows from 0, such as `/months/0/revenue`. The message says what is wrong with a pipe." },
  "binding.not-permitted": { means: "This prop does not take a pointer.", fix: "Write the value itself. The message lists the props that take a pointer." },
  "binding.required": { means: "A figure was typed where it has to come from your data.", fix: "Put the figure in `data` and point at it: `{ \"path\": \"/revenue\" }`." },
  "calc.cycle": { means: "A calculation reads its own result.", fix: "Take one of the links out, so that each calculation reads only earlier ones." },
  "calc.duplicate-key": { means: "Two calculations give their result the same name.", fix: "Give each its own key." },
  "url.unsafe": { means: "An address is not allowed.", fix: "Use `https`, `http` or `mailto`. If your `url` policy lists origins, the address has to be on one of them." },
  "url.bound-not-permitted": { means: "An address may not come from data here.", fix: "Write the address in the plan. Data may give it only where the component allows that and your `url` policy lists the `origins`." },
  "action.unknown": { means: "The plan names an action your app did not register.", fix: "Register it, and pass `policy: { actions: Object.keys(actions) }` to the store." },
  "action.invalid": { means: "A prop that calls an action does not hold one.", fix: "Write `{ \"action\": \"name\", \"payload\": { } }`." },
  "data.patch-failed": { means: "A change to the data did not apply, so none of it did.", fix: "Check each path against the data as it is now. Use `add`, `replace`, `remove` and `test`." },
  "data.stale-revision": { means: "A change was written for older data.", fix: "Send it again with the present `baseDataRevision`." },
  "data.invalid": { means: "The data or a descriptor could not be used, or a chart became a table.", fix: "Data has to be plain JSON. A descriptor needs a `path` and a `kind`. The message gives the reason." },
  "value.missing": { means: "A pointer leads to nothing. The reader sees \"Not available\".", fix: "Compare the path with the data, name by name. A `data` prop takes the place of data from the stream." },
  "value.invalid": { means: "A pointer or its pipe could not be worked out.", fix: "The message says why. Check that the pipe fits what is at the path, such as a sum over rows." },
  "host.invalid": { means: "Your own code passed something the engine cannot use.", fix: "Check the message you pass: an `id`, a list of `parts`, and data that is plain JSON." },
  "a2ui.invalid": { means: "Something from an A2UI agent was refused.", fix: "The message names the part. Check it against A2UI 1.0." },
  "a2ui.unsupported": { means: "An A2UI feature that Parergon does not have was left out.", fix: "Leave it out of what the agent sends, or draw that part yourself." },
  "a2ui.adapted": { means: "An A2UI component is shown as something close to it.", fix: "Nothing to do, unless the message shows a change you do not want." },
  "a2ui.untrusted": { means: "Data from the agent and data from your app were mixed in a way that is not allowed.", fix: "Pass your figures as `hostData`. Do not send them back to the agent in an event or an address." },
  "agui.invalid": { means: "An AG-UI event has the wrong shape.", fix: "Check it against AG-UI 1.0." },
  "agui.unsupported": { means: "An AG-UI event was ignored.", fix: "Nothing to do, unless you need it. If so, handle it in your own code." },
  "agui.untrusted": { means: "A tool's result or the agent's state was left out, because you did not trust it.", fix: "Add the tool to `trustedTools`, if you trust its server. Set `trustState` only if no model can write to the state." },
  "render.error": { means: "A component threw while it was drawn. The rest of the answer stays.", fix: "Look at the named component. If it is your own, check that it copes with missing values." },
  "action.failed": { means: "Your action's handler threw.", fix: "Fix the handler. The reader sees the message you throw, so make it a clear one." },
  "action.rejected": { means: "An action's payload did not pass its schema, so your handler was not called.", fix: "Compare the payload in the plan with the action's schema." },
};
