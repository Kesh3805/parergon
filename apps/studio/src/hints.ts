/** One-line remedies per diagnostic code, shown under the message in Issues and the inspector. */
const HINTS: Record<string, string> = {
  "binding.required": 'Bind the prop to host data, e.g. "value": { "path": "/total" }. Grounded props never accept literals.',
  "url.unsafe": "Use an https: link on an allowed host, or bind the URL to host data the component definition permits.",
  "component.unknown": "Use a component from the catalog, or register this type with the host before the model may use it.",
  "surface.invalid": "Fix the reasons listed with it; the whole surface is refused so nothing partial renders.",
  "surface.cycle": "Make every child appear under exactly one parent; the reachable graph must be a tree.",
  "surface.unknown": "Send a surface.snapshot for this id before patching it.",
  "node.invalid": "Give the node an id, a type and props that match its catalog schema.",
  "props.invalid": "Match the component's prop schema; the inspector's Props section shows what was sent.",
  "value.missing": "Check the pointer against the Data tab, or send the value in a data.patch.",
  "value.invalid": "Send a value of the type the prop expects (for example a number for a KPI).",
  "data.invalid": "Send JSON data the patch can apply to; array indices may not exceed the array length.",
  "event.invalid": "Send a versioned event with messageId, streamId and a sequence number.",
  "stream.duplicate": "Nothing to fix: duplicates are dropped by design. Check the sender if it happens often.",
  "action.unknown": "Register the action with the host, or remove the button.",
  "action.rejected": "The host refused the call; check its policy and the payload.",
  "action.invalid": "Send an action reference with a name and a JSON payload.",
  "action.failed": "The host handler threw; check the Actions log for its result.",
  "render.error": "A component threw while rendering; its error boundary kept the rest of the message.",
  "host.invalid": "Check the host configuration passed to the provider.",
};

/** What is wrong, without the summary that a surface was refused for it. Counted everywhere the same way. */
export const causes = <D extends { readonly code: string; readonly surfaceId?: string | undefined }>(list: readonly D[]): D[] => list.filter((d) => d.code !== "surface.invalid" || !list.some((o) => o !== d && o.code !== d.code && o.surfaceId === d.surfaceId));

export function hintFor(code: string): string | undefined {
  return HINTS[code];
}
