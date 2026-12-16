/**
 * Where the figures come from, in the host's words. A descriptor names the source of one structure
 * in message data; a figure bound inside that structure shows it. Nothing here reads the model's
 * output: a source the host did not declare is never guessed, and never implied for its neighbours.
 */
import type { DataDescriptor, Frame, FrameNode, Registry } from "@parergon/core";
import { createContext, useContext, useMemo } from "react";

/** The host's descriptors, for the surfaces of one message. */
export const DescriptorsContext = createContext<readonly DataDescriptor[] | undefined>(undefined);
/** The line each node shows under itself. */
export const SourceLinesContext = createContext<ReadonlyMap<string, string> | undefined>(undefined);

/** These say it once for everything inside them; a figure anywhere else speaks for itself. */
const UNITS = new Set(["Card", "Form", "Grid", "Row"]);
/** The line stands inside these, at the foot of what they hold. */
export const SOURCE_INSIDE = new Set(["Card", "Form"]);

const DATE = /^\d{4}-\d{2}-\d{2}/;
let dates: Intl.DateTimeFormat | undefined;
function formatDate(value: string): string {
  const time = DATE.test(value) ? Date.parse(value.slice(0, 10)) : NaN;
  if (Number.isNaN(time)) return value;
  dates ??= new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
  return dates.format(time);
}

/** The closest descriptor around a pointer decides, whether or not it names a source. */
function sourceOf(pointer: string, descriptors: readonly DataDescriptor[]): string | undefined {
  let best: DataDescriptor | undefined;
  for (const d of descriptors) if ((pointer === d.path || pointer.startsWith(`${d.path}/`)) && d.path.length >= (best?.path.length ?? 0)) best = d;
  const { source, asOf } = best?.provenance ?? {};
  if (typeof source !== "string" || !source) return undefined;
  return typeof asOf === "string" && asOf ? `${source}, as of ${formatDate(asOf)}` : source;
}

const nameOf = (node: FrameNode): string | undefined => ["label", "title", "caption"].map((k) => node.props[k]).find((v): v is string => typeof v === "string" && v !== "");

interface Figure {
  readonly name: string | undefined;
  readonly source: string | undefined;
}

/** Which node shows which line. Exported for tests. */
export function sourceLines(frame: Frame, registry: Registry, descriptors: readonly DataDescriptor[] | undefined): ReadonlyMap<string, string> | undefined {
  if (!descriptors?.some((d) => d.provenance?.source)) return undefined;
  const units = new Map<string, Figure[]>();
  const visit = (id: string, unit: string | undefined): void => {
    const node = frame.nodes[id];
    if (!node || node.status === "degraded") return;
    const role = registry.get(node.type)?.role;
    const owner = unit ?? (UNITS.has(node.type) ? id : undefined);
    if (role === "data" || role === "planning" || node.type === "Choices") {
      const key = owner ?? id;
      const figures = units.get(key) ?? [];
      units.set(key, figures);
      for (const b of node.bindings) if (b.dataPointer.startsWith("/") || b.dataPointer === "") figures.push({ name: nameOf(node), source: sourceOf(b.dataPointer, descriptors) });
    }
    node.children.forEach((child) => visit(child, owner));
  };
  visit(frame.rootId, undefined);

  const lines = new Map<string, string>();
  const all = [...units.values()].flat();
  const only = all[0]?.source;
  // One source for everything is said once, at the end of the surface.
  if (units.size > 1 && only !== undefined && all.every((f) => f.source === only)) return lines.set(frame.rootId, `Source: ${only}`);
  for (const [id, figures] of units) {
    const sources = [...new Set(figures.map((f) => f.source))];
    const known = sources.filter((s): s is string => s !== undefined);
    if (known.length === 0) continue;
    if (sources.length === 1) lines.set(id, `Source: ${known[0]}`);
    // Mixed: each source says which figures it stands for, so none borrows another's.
    else lines.set(id, known.map((s) => `${[...new Set(figures.filter((f) => f.source === s).map((f) => f.name ?? "Data"))].join(", ")}: ${s}`).join(". "));
  }
  return lines;
}

/** The same map while the lines say the same, so a frame that changes no source re-renders nothing for it. */
export function useSourceLines(frame: Frame, registry: Registry): ReadonlyMap<string, string> | undefined {
  const descriptors = useContext(DescriptorsContext);
  const lines = useMemo(() => sourceLines(frame, registry, descriptors), [frame, registry, descriptors]);
  const said = lines && JSON.stringify([...lines]);
  return useMemo(() => lines, [said]);
}
