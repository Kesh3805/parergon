/**
 * Deterministic composition (PRD P05, §8): manifest → intent → a surface from a finite pattern
 * library. Pure: identical inputs give deep-equal outputs (no clocks, no randomness; iteration
 * follows descriptor order and data key order only).
 *
 * Patterns:
 * - metrics: one → a single Kpi; several → a Grid of Kpi (at most `maxKpis` in total);
 * - trend-eligible series → LineChart (it renders its own table fallback), or a Table when the
 *   series has more than `maxChartPoints` rows;
 * - breakdown-eligible answer table → DonutChart;
 * - comparison-eligible table → BarChart (only with ≤ 12 rows, one shared unit and a unique
 *   category field) followed by a Table; otherwise a Table alone;
 * - record → KeyValue; plan list → Checklist (boolean status) or Timeline (date);
 * - anything else presentable → Table.
 * One part leads. Metrics open the answer; then the collections, in descriptor order; a record is support, and stands
 * beside them where there is room and after them where there is not (Grid `lead`). Small parts pair up. Evidence
 * follows, inside Section "Evidence" when there is more than one of it. Every data value is a binding into host data;
 * labels and units come from descriptors only.
 */
import { parsePointer } from "../bindings/pointer.js";
import { diag, type Diagnostic, type DiagnosticContext } from "../protocol/diagnostics.js";
import { isValidId } from "../protocol/guards.js";
import { DEFAULT_LIMITS } from "../protocol/limits.js";
import type { ComponentNode, Surface } from "../protocol/types.js";
import { createRegistry, type Registry } from "../registry/registry.js";
import { validateSurface } from "../validate/surface.js";
import { categoryField, classifyIntent, dateField, doneField, isBreakdownEligible, isComparisonEligible, isPlanEligible, isTrendEligible, labelField, sharesUnit } from "./intent.js";
import { buildManifest, defined } from "./manifest.js";
import { composeRegistryDefinitions } from "./registry.js";
import { DEFAULT_COMPOSE_BUDGETS, type ComposeBudgets, type DataDescriptor, type Intent, type Manifest, type ManifestEntry, type ManifestField } from "./types.js";

export interface ComposeInput {
  readonly messageId: string;
  readonly data: unknown;
  readonly descriptors: readonly DataDescriptor[];
  readonly text?: string;
  readonly surfaceId?: string;
  readonly budgets?: Partial<ComposeBudgets>;
}

export interface ComposeResult {
  readonly surface: Surface | undefined;
  readonly intent: Intent;
  readonly manifest: Manifest;
  /** Manifest diagnostics followed by composition diagnostics. */
  readonly diagnostics: Diagnostic[];
}

export const DEFAULT_SURFACE_ID = "auto";
export const MAX_BAR_CATEGORIES = 12;
const MAX_COLUMNS = 50;
const MAX_GRID_COLUMNS = 4;
const MAX_PAIRED_COLUMNS = 5;

let registryCache: Registry | undefined;
/** The registry matching composeRegistryDefinitions(), created on first use. */
export function composeRegistry(): Registry {
  registryCache ??= createRegistry(composeRegistryDefinitions());
  return registryCache;
}

interface Block {
  readonly id: string;
  readonly type: string;
  readonly props: Record<string, unknown>;
  readonly children?: Block[];
  /** Too long or too broad to stand in half the width. */
  readonly broad?: boolean;
}

function resolveBudgets(overrides: Partial<ComposeBudgets> | undefined): ComposeBudgets {
  const pick = (key: keyof ComposeBudgets, min: number): number => {
    const value = overrides?.[key];
    return typeof value === "number" && Number.isSafeInteger(value) && value >= min ? value : DEFAULT_COMPOSE_BUDGETS[key];
  };
  return { maxNodes: pick("maxNodes", 1), maxDepth: pick("maxDepth", 1), maxChartPoints: pick("maxChartPoints", 0), maxKpis: pick("maxKpis", 0) };
}

/** Descriptor label, else the last token of the descriptor's own path. */
function labelOf(entry: ManifestEntry): string {
  const parsed = parsePointer(entry.path);
  return (entry.label ?? (parsed.ok && parsed.tokens.at(-1)?.slice(0, 200))) || "Data";
}

/** Manifest entries only exist for parseable, unblocked pointers, so the path is bound verbatim. */
const bind = (entry: ManifestEntry): { path: string } => ({ path: entry.path });

const card = (id: string, children: Block[]): Block => ({ id: `${id}.card`, type: "Card", props: {}, children });

const withUnit = (props: Record<string, unknown>, unit: string | undefined): Record<string, unknown> => defined({ ...props, unit });

function kpi(entry: ManifestEntry): Block {
  return { id: `d${entry.index}.kpi`, type: "Kpi", props: withUnit({ label: labelOf(entry), value: bind(entry) }, entry.unit) };
}

/** The fields to show, under their own names. Nested values have no place in a cell. */
function shown(entry: ManifestEntry, more?: (f: ManifestField) => Record<string, unknown>): Record<string, unknown>[] {
  return (entry.fields ?? [])
    .filter((f) => entry.about?.[f.name] !== false && f.type !== "other" && (f.type !== "null" || entry.kind === "record"))
    .slice(0, MAX_COLUMNS)
    .map((f) => {
      const said = entry.about?.[f.name] || undefined;
      const unit = said?.unit ?? (entry.measures?.includes(f.name) ? entry.unit : undefined);
      // "Amount cents" over $19.99 would be wrong: a unit in hundredths has already said it.
      const label = said?.label ?? humanize(f.name).replace(unit?.endsWith("/100") ? " cents" : "", "");
      return withUnit({ key: f.name, label, ...more?.(f) }, unit);
    });
}

/** Series names: the host's, or else the field's own. */
const named = ({ about, measures }: ManifestEntry) => ({ labels: measures!.map((m) => (about?.[m] || undefined)?.label ?? humanize(m)) });

function table(entry: ManifestEntry): Block {
  const columns = shown(entry, (f) => ({ align: f.type === "number" ? "end" : "start" }));
  const props: Record<string, unknown> = { caption: labelOf(entry), rows: bind(entry), columns };
  if (entry.key !== undefined && entry.keyUnique === true) props["rowKey"] = entry.key;
  if (columns.length > 2 && columns.some((c) => c["key"] === entry.group)) props["groupBy"] = entry.group;
  return { id: `d${entry.index}.table`, type: "Table", props, broad: entry.rowCount! > MAX_BAR_CATEGORIES || columns.length > MAX_PAIRED_COLUMNS };
}

interface BlockContext {
  readonly budgets: ComposeBudgets;
  readonly diagnostics: Diagnostic[];
  readonly base: DiagnosticContext;
}

function entryBlocks(entry: ManifestEntry, ctx: BlockContext): Block[] {
  const rows = entry.rowCount ?? 0;
  const tooManyPoints = rows > ctx.budgets.maxChartPoints;
  const pointsNote = (): void => {
    ctx.diagnostics.push(diag("data.invalid", "info", `Descriptor ${entry.index}: ${rows} rows are past maxChartPoints; shown as a table`, { ...ctx.base, pointer: entry.path }));
  };
  switch (entry.kind) {
    case "metric":
      return [kpi(entry)];
    case "record": {
      return [{ id: `d${entry.index}.kv`, type: "KeyValue", props: { title: labelOf(entry), data: bind(entry), fields: shown(entry) } }];
    }
    case "list": {
      if (isPlanEligible(entry)) {
        const props = { title: labelOf(entry), items: bind(entry), labelKey: labelField(entry)! };
        const done = doneField(entry);
        return done !== undefined
          ? [{ id: `d${entry.index}.checklist`, type: "Checklist", props: { ...props, doneKey: done } }]
          : [{ id: `d${entry.index}.timeline`, type: "Timeline", props: { ...props, dateKey: dateField(entry)! } }];
      }
      return [table(entry)];
    }
    case "series": {
      const trend = isTrendEligible(entry);
      if (trend && tooManyPoints) pointsNote();
      else if (trend) {
        const props = withUnit({ title: labelOf(entry), data: entry.time!.reversed ? { ...bind(entry), pipe: [{ sort: { field: entry.time!.field } }] } : bind(entry), x: entry.time!.field, y: [...(entry.measures ?? [])], ...named(entry) }, entry.unit);
        return [{ id: `d${entry.index}.line`, type: "LineChart", props }];
      }
      return [table(entry)];
    }
    case "table": {
      const category = categoryField(entry);
      if (isBreakdownEligible(entry) && !tooManyPoints) {
        const props = withUnit({ title: labelOf(entry), data: bind(entry), label: category!, value: entry.measures![0]! }, entry.unit);
        return [{ id: `d${entry.index}.donut`, type: "DonutChart", props }];
      }
      if (isComparisonEligible(entry)) {
        const rowsBelow = table(entry);
        if (rows <= MAX_BAR_CATEGORIES && sharesUnit(entry) && category !== undefined) {
          if (tooManyPoints) pointsNote();
          else {
            const bars = { id: `d${entry.index}.bar`, type: "BarChart", props: withUnit({ title: labelOf(entry), data: bind(entry), x: category, y: [...entry.measures!], ...named(entry) }, entry.unit) };
            // Bars carry their own figures and open as a table, so a table of nothing else would say it all twice.
            const more = (rowsBelow.props["columns"] as { key: string }[]).some((c) => c.key !== category && !entry.measures!.includes(c.key));
            if (!more) return [bars];
            rowsBelow.props["caption"] = "All columns";
            return [card(`d${entry.index}`, [bars, rowsBelow])];
          }
        }
        return [rowsBelow];
      }
      return [table(entry)];
    }
  }
}

/** Builds the blocks for one role group; metrics gather at the position of the first metric. */
function groupBlocks(entries: readonly ManifestEntry[], groupName: string, ctx: BlockContext): Block[] {
  const blocks: Block[] = [];
  const metrics = entries.filter((e) => e.kind === "metric");
  let metricsPlaced = false;
  for (const entry of entries) {
    if (entry.kind === "metric") {
      if (metricsPlaced) continue;
      metricsPlaced = true;
      if (metrics.length === 1) blocks.push(kpi(entry));
      else blocks.push({ id: `${groupName}.grid`, type: "Grid", props: { columns: Math.min(metrics.length, MAX_GRID_COLUMNS) }, children: metrics.map(kpi) });
      continue;
    }
    blocks.push(...entryBlocks(entry, ctx));
  }
  return blocks;
}

const FIGURES = new Set(["Kpi", "Grid"]);
const isFigure = (b: Block | undefined): boolean => FIGURES.has(b?.type ?? "");
const stack = (id: string, blocks: readonly Block[]): Block => (blocks.length === 1 ? blocks[0]! : { id, type: "Stack", props: { gap: "md" }, children: [...blocks] });

/** The parts of an answer and what they rest on. One table or chart of evidence says what it is by itself. */
const assembled = (answer: readonly Block[], evidence: readonly Block[]): Block[] => [...answer, ...(evidence.length > 1 || isFigure(evidence[0]) ? [{ id: "evidence", type: "Section", props: { title: "Evidence" }, children: [...evidence] }] : evidence)];

function assemble(answer: readonly Block[], evidence: readonly Block[]): Block | undefined {
  const all = assembled(answer, evidence);
  return all.length === 0 ? undefined : stack("root", all);
}

const CHARTS = new Set(["LineChart", "BarChart", "DonutChart"]);
/** One figure, and the charts after it in the same unit, are one answer: they share a card. */
function sheet(blocks: readonly Block[]): readonly Block[] {
  const unit = blocks[0]?.type === "Kpi" && blocks[0].props["unit"];
  if (!unit) return blocks;
  let n = 1;
  while (CHARTS.has(blocks[n]?.type ?? "") && blocks[n]!.props["unit"] === unit) n++;
  return n > 1 ? [card("answer", blocks.slice(0, n)), ...blocks.slice(n)] : blocks;
}

/** Parts that lead stand alone or, when both are small, two by two. With an odd one out, the first has the width to itself. */
function pairs(blocks: readonly Block[]): Block[] {
  const out = blocks.slice(0, blocks.length % 2);
  for (let i = out.length; i < blocks.length; i += 2) {
    const two = blocks.slice(i, i + 2);
    if (two.some((b) => b.broad)) out.push(...two);
    else out.push({ id: `pair${i}`, type: "Grid", props: { columns: 2 }, children: two });
  }
  return out;
}

/** Figures open, then what answers, in the order it was given. Facts about it are support: beside it, or after it on a phone. */
function arrange(answer: readonly Block[], evidence: readonly Block[]): Block | undefined {
  const isFact = (b: Block) => b.type === "KeyValue";
  const facts = answer.filter(isFact);
  const parts = sheet([...answer.filter(isFigure), ...answer.filter((b) => !isFigure(b) && !isFact(b))]);
  const top = parts.slice(0, +isFigure(parts[0]));
  const main = pairs(parts.slice(top.length));
  // Beside figures alone there is nothing for facts to stand next to.
  if (!facts.length || !main.length) return assemble([...top, ...main, ...facts], evidence);
  return stack("root", [...top, { id: "lead", type: "Grid", props: { lead: true }, children: [stack("main", assembled(main, evidence)), stack("facts", facts)] }]);
}

const depthOf = (block: Block): number => 1 + Math.max(0, ...(block.children ?? []).map(depthOf));
const countOf = (block: Block): number => 1 + (block.children ?? []).reduce((n, c) => n + countOf(c), 0);

/** Replaces Grid blocks by their Kpi children (used when the depth budget is tight). */
const unwrapGrids = (blocks: readonly Block[]): Block[] => blocks.flatMap((b) => (b.type === "Grid" ? (b.children ?? []) : [b]));

/** Removes the last leaf of a group in place (from inside a trailing Grid first). */
function popLast(blocks: Block[]): void {
  const last = blocks[blocks.length - 1];
  if (!last) return;
  if (last.type === "Grid" && last.children && last.children.length > 2) {
    blocks[blocks.length - 1] = { ...last, props: { columns: Math.min(last.children.length - 1, MAX_GRID_COLUMNS) }, children: last.children.slice(0, -1) };
  } else if (last.children?.length === 2) {
    blocks[blocks.length - 1] = last.children![0]!;
  } else blocks.pop();
}

function emit(block: Block, nodes: Record<string, ComponentNode>): void {
  const children = block.children;
  nodes[block.id] = children ? { id: block.id, type: block.type, props: block.props, children: children.map((c) => c.id) } : { id: block.id, type: block.type, props: block.props };
  for (const child of children ?? []) emit(child, nodes);
}

const ACRONYMS = new Set(["id", "url", "uri", "api", "sku", "ip", "kpi", "sso"]);

/**
 * Field name → column label: "createdAt" / "created_at" → "Created at", "id" → "ID". Deterministic,
 * and only reformats the field name the host already exposed; it never invents words.
 */
export function humanize(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.toLowerCase()));
  if (words.length === 0) return name;
  const first = words[0]!;
  words[0] = first === first.toUpperCase() ? first : first.charAt(0).toUpperCase() + first.slice(1);
  return words.join(" ");
}

export function compose(input: ComposeInput): ComposeResult {
  const budgets = resolveBudgets(input.budgets);
  const surfaceId = input.surfaceId ?? DEFAULT_SURFACE_ID;
  const messageId = typeof input.messageId === "string" ? input.messageId : "";
  const named = messageId !== "" ? { messageId } : {};
  const base: DiagnosticContext = { ...named, surfaceId };
  const manifest = buildManifest(input.data, input.descriptors, base);
  const text = input.text;
  const intent = classifyIntent(manifest, typeof text === "string" ? { text } : {});
  const diagnostics: Diagnostic[] = [...manifest.diagnostics];
  const done = (surface: Surface | undefined): ComposeResult => ({ surface, intent, manifest, diagnostics });

  if (intent === "TEXT_ONLY") return done(undefined);
  if (!isValidId(surfaceId, DEFAULT_LIMITS)) {
    diagnostics.push(diag("surface.invalid", "error", "Invalid surfaceId; no surface composed", base));
    return done(undefined);
  }

  const usable = manifest.entries.filter((e) => e.usable);
  // Kpi budget: answer metrics first, then evidence metrics, in descriptor order.
  const metricOrder = [...usable.filter((e) => e.kind === "metric" && e.role === "answer"), ...usable.filter((e) => e.kind === "metric" && e.role === "evidence")];
  const droppedMetrics = new Set(metricOrder.slice(budgets.maxKpis).map((e) => e.index));
  if (droppedMetrics.size > 0) {
    diagnostics.push(diag("surface.too-many-nodes", "warning", `${droppedMetrics.size} metrics left out for maxKpis`, base));
  }
  const kept = usable.filter((e) => !droppedMetrics.has(e.index));
  const ctx: BlockContext = { budgets, diagnostics, base };
  let answer = groupBlocks(kept.filter((e) => e.role === "answer"), "answer", ctx);
  let evidence = groupBlocks(kept.filter((e) => e.role === "evidence"), "evidence", ctx);

  // Depth budget: unwrap grids, then drop evidence, then keep only the first answer block.
  let root = assemble(answer, evidence);
  const tooDeep = () => root !== undefined && depthOf(root) > budgets.maxDepth;
  const cut = (what: string): void => {
    if (what) diagnostics.push(diag("surface.too-deep", "warning", `${what} left out for maxDepth`, base));
    root = assemble(answer, evidence);
  };
  if (tooDeep()) {
    answer = unwrapGrids(answer);
    evidence = unwrapGrids(evidence);
    cut("");
  }
  if (tooDeep() && evidence.length > 0) {
    evidence = [];
    cut("Evidence");
  }
  if (tooDeep()) {
    answer = answer.slice(0, 1);
    cut("All but the first block");
  }
  if (tooDeep()) root = undefined;

  // Node budget: drop trailing evidence leaves, then trailing answer leaves.
  let dropped = 0;
  while (root && countOf(root) > budgets.maxNodes) {
    if (evidence.length > 0) popLast(evidence);
    else popLast(answer);
    dropped++;
    root = assemble(answer, evidence);
  }
  if (dropped > 0) diagnostics.push(diag("surface.too-many-nodes", "warning", `${dropped} blocks left out for maxNodes`, base));

  const shared = arrange(answer, evidence);
  if (root && shared && depthOf(shared) <= budgets.maxDepth && countOf(shared) <= budgets.maxNodes) root = shared;
  if (!root) return done(undefined);
  const nodes: Record<string, ComponentNode> = {};
  emit(root, nodes);
  const surface: Surface = { id: surfaceId, revision: 0, rootId: root.id, nodes };

  // Self-check: the composer must only ever emit valid surfaces.
  const check = validateSurface(surface, {
    limits: { ...DEFAULT_LIMITS, maxNodes: Math.min(DEFAULT_LIMITS.maxNodes, budgets.maxNodes), maxDepth: Math.min(DEFAULT_LIMITS.maxDepth, budgets.maxDepth) },
    // Its types and bindings are fixed by the code above and held to `composeRegistry()` by property tests.
    allowStaged: false,
    // The units here are the host's own, from its descriptors: what they are given to is in them.
    policy: { cents: kept.flatMap((e) => [e.path.split("/").pop()!, ...(e.fields ?? []).map((f) => f.name)]) },
    ...named,
  });
  if (!check.ok) {
    diagnostics.push(...check.diagnostics);
    return done(undefined);
  }
  return done(surface);
}
