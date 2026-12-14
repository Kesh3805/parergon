/**
 * Fault injection: edits a scenario's JSON so the engine has something to refuse. Each fault is
 * something a model can really emit; the point is to watch the refusal, not to break the Studio.
 */
type Json = { [key: string]: unknown };
type SurfaceJson = { id: string; rootId: string; nodes: { [id: string]: Json } };

export interface Fault {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly node: (id: string) => Json;
}

export const FAULTS: readonly Fault[] = [
  { id: "number", label: "Invented number", detail: "A KPI with a literal value instead of a binding", node: (id) => ({ id, type: "Kpi", props: { label: "Net margin", value: 0.42, unit: "%" } }) },
  { id: "unknown", label: "Unknown component", detail: "A component the catalogue does not register", node: (id) => ({ id, type: "HtmlEmbed", props: { html: "<img src=x onerror=alert(1)>" } }) },
  { id: "url", label: "Unsafe link", detail: "A citation pointing at a javascript: URL", node: (id) => ({ id, type: "Citation", props: { label: "Source", href: "javascript:alert(document.cookie)" } }) },
  { id: "action", label: "Unregistered action", detail: "A button calling an action the host never registered", node: (id) => ({ id, type: "Button", props: { label: "Drop table", variant: "danger", onPress: { action: "drop_table" } } }) },
  { id: "binding", label: "Dangling binding", detail: "A KPI bound to a path that does not exist", node: (id) => ({ id, type: "Kpi", props: { label: "Churn", value: { path: "/does/not/exist" } } }) },
];

function isSurface(value: unknown): value is SurfaceJson {
  return typeof value === "object" && value !== null && typeof (value as Json)["rootId"] === "string" && typeof (value as Json)["nodes"] === "object";
}

/** Every surface object anywhere in the payload (message parts or stream snapshots). */
function findSurfaces(value: unknown, out: SurfaceJson[] = []): SurfaceJson[] {
  if (isSurface(value)) out.push(value);
  else if (Array.isArray(value)) for (const v of value) findSurfaces(v, out);
  else if (typeof value === "object" && value !== null) for (const v of Object.values(value)) findSurfaces(v, out);
  return out;
}

export function canInject(payload: unknown): boolean {
  return findSurfaces(payload).length > 0;
}

/** Returns a new payload with the fault attached to the first surface's root, plus the new node id. */
export function inject(payload: unknown, fault: Fault): { payload: unknown; nodeId: string } | undefined {
  const copy = structuredClone(payload);
  const surface = findSurfaces(copy)[0];
  if (!surface) return undefined;
  let n = 1;
  while (surface.nodes[`fault_${fault.id}${n === 1 ? "" : n}`]) n++;
  const nodeId = `fault_${fault.id}${n === 1 ? "" : n}`;
  surface.nodes[nodeId] = fault.node(nodeId);
  const root = surface.nodes[surface.rootId];
  if (root && Array.isArray(root["children"])) {
    (root["children"] as string[]).push(nodeId);
  } else {
    // A leaf root (e.g. a lone Button): wrap it in a Stack so both render side by side.
    const wrapId = `fault_root${n === 1 ? "" : n}`;
    surface.nodes[wrapId] = { id: wrapId, type: "Stack", props: { gap: "sm" }, children: [surface.rootId, nodeId] };
    surface.rootId = wrapId;
  }
  return { payload: copy, nodeId };
}
