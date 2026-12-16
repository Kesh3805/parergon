/**
 * One A2UI surface → one Parergon surface (ADR-020). The agent's values become literal text here;
 * only a path under `/host` stays a binding. See a2ui.ts for the session around it.
 */
import { containsBinding, resolvePointer } from "../bindings/resolve.js";
import { formatPointer, isArrayIndex, parsePointer, step } from "../bindings/pointer.js";
import { diag, type Diagnostic, type DiagnosticCode, type DiagnosticSeverity } from "../protocol/diagnostics.js";
import { BLOCKED_KEYS, hasOwn, isBinding, isPlainObject, isStateRef } from "../protocol/guards.js";
import type { Limits, Policy } from "../protocol/limits.js";
import type { ComponentNode, DataAnnotations, JsonValue, Surface } from "../protocol/types.js";
import { isBindableProp, type Registry } from "../registry/registry.js";
import { validateNode } from "../validate/surface.js";
import { formatDate, formatDecimal, parseTemplate, plural, toText, type Expression, type TextFormat } from "./a2ui-format.js";
import { sanitizeId } from "./ai-sdk.js";

/** The catalog every A2UI agent knows: text, layout and inputs. It has no figures. */
export const A2UI_BASIC_CATALOG = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
/** Where an agent finds host data in its data model. */
export const A2UI_HOST_PATH = "/host";

export type A2UIComponent = { readonly [key: string]: unknown } & { readonly id: string; readonly component: string };

/** A place in the data model: the agent's own, or the host's when `host` is set. */
export interface Place {
  readonly host: boolean;
  readonly tokens: readonly string[];
}
export const ROOT: Place = { host: false, tokens: [] };

export interface ConvertInput {
  readonly surfaceId: string;
  readonly revision: number;
  readonly catalogId: string | undefined;
  readonly components: ReadonlyMap<string, A2UIComponent>;
  /** The agent's data model for this surface. Never enters message data. */
  readonly agentData: unknown;
  readonly hostData: JsonValue | undefined;
  readonly annotations: DataAnnotations | undefined;
  readonly registry: Registry;
  readonly policy: Policy | undefined;
  readonly limits: Limits;
  readonly format: TextFormat;
  readonly eventAction: string;
  readonly ownCatalog: string;
  readonly ended: boolean;
}

const OMITTED = "Part of this answer could not be shown.";
const ENVELOPE = new Set(["id", "component", "@catalogId", "@accessibility"]);
const MARKDOWN = /^\s*#{1,6}\s|[*`]|\b_|\]\(|\n/;
const JUSTIFY: { readonly [a2ui: string]: string } = { start: "start", center: "center", end: "end", spaceBetween: "between" };

/** Anything Markdown could turn into a link, escapes and entities included: they are undone before links are looked for. */
const LINK = /[\][<\\]|&#?\w+;|:\/\/|www\.|mailto:/i;
const mayLink = (value: unknown): boolean => (typeof value === "string" ? LINK.test(value) : typeof value === "object" && value !== null && Object.values(value).some(mayLink));

/** Why a component is left out: thrown while converting it, caught at its place in the tree. */
export class Refusal extends Error {
  constructor(
    readonly code: DiagnosticCode,
    reason: string,
    readonly notice: string = OMITTED,
  ) {
    super(reason);
  }
}

type Props = { readonly [key: string]: unknown };

/** One appearance of a component: a template makes several, each with its own data scope. */
interface Instance {
  readonly component: A2UIComponent;
  readonly key: string;
  readonly scope: Place;
  readonly index: number | undefined;
  readonly path: readonly string[];
}

function setOwn(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

/** A2UI's pointer rules: repeated and trailing slashes collapse; without a leading slash it is relative. */
export function locate(path: string, scope: Place): Place {
  const absolute = path.startsWith("/");
  const normal = path === "." ? "" : path.replace(/\/{2,}/g, "/").replace(/\/$/, "");
  const parsed = parsePointer(normal === "" || absolute ? normal : `/${normal}`);
  if (!parsed.ok || parsed.tokens.some((t) => BLOCKED_KEYS.has(t))) throw new Refusal("a2ui.invalid", "Invalid data path");
  if (!absolute) return { host: scope.host, tokens: [...scope.tokens, ...parsed.tokens] };
  return parsed.tokens[0] === A2UI_HOST_PATH.slice(1) ? { host: true, tokens: parsed.tokens.slice(1) } : { host: false, tokens: parsed.tokens };
}

/** The path of a value that is exactly `{ "@path": … }`. */
const UNBOUND = `must be bound to host data under ${A2UI_HOST_PATH}`;
const LEFT_OUT = "A figure was left out because its source could not be confirmed.";

function pathOf(value: unknown): string | undefined {
  return isPlainObject(value) && typeof value["@path"] === "string" && Object.keys(value).length === 1 ? value["@path"] : undefined;
}

/** A state key for a place, one to one, within the id alphabet. */
const inputKey = (place: Place): string => `in${formatPointer(place.tokens).replace(/[^A-Za-z0-9-]/g, (c) => `_${c.charCodeAt(0).toString(16)}.`)}`;

const readable = (name: string): string => {
  const words = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Which components a component names, for telling which were never placed. */
function references(c: A2UIComponent): unknown[] {
  const kids = c["children"];
  const tabs = Array.isArray(c["tabs"]) ? c["tabs"].map((t) => (isPlainObject(t) ? t["child"] : undefined)) : [];
  return [c["child"], c["trigger"], c["content"], ...tabs, ...(Array.isArray(kids) ? kids : isPlainObject(kids) ? [kids["componentId"]] : [])];
}

/** An input's state key; `list` inputs hold A2UI's one-item list as a single value here. */
export type Inputs = ReadonlyMap<string, { readonly list: boolean }>;

export interface Converted {
  readonly surface: Surface | undefined;
  readonly diagnostics: readonly Diagnostic[];
  readonly inputs: Inputs;
}

/** Text can name an input that comes after it, so a surface with inputs is converted twice. */
export function convertSurface(from: ConvertInput): Converted {
  const first = convert(from, new Map());
  return first.inputs.size > 0 ? convert(from, first.inputs) : first;
}

function convert(from: ConvertInput, known: Inputs): Converted {
  const { components, limits, format, registry, ended } = from;
  const nodes: Record<string, ComponentNode> = {};
  const added: string[] = [];
  const diagnostics = new Map<string, Diagnostic>();
  const inputs = new Map<string, { readonly list: boolean }>();
  let count = 0;
  // Every ancestor of the last component is added after it, perhaps with a notice of its own.
  const room = limits.maxNodes - 2 * limits.maxDepth;
  const maxVisits = limits.maxNodes * 20;
  let full = false;
  let hostReads = 0;
  let visits = 0; // what is looked at costs time even when it adds no node

  const report = (code: DiagnosticCode, severity: DiagnosticSeverity, message: string, nodeId?: string, prop?: string) => {
    const d = diag(code, severity, message, { surfaceId: from.surfaceId, ...(nodeId ? { nodeId: sanitizeId(nodeId) } : {}), ...(prop ? { prop: prop.slice(0, 64) } : {}) });
    diagnostics.set(JSON.stringify(d), d); // a template repeats its reports; once is enough
  };

  // --- Nodes -------------------------------------------------------------------------------

  const add = (key: string, type: string, props: Props, children?: readonly string[]): string => {
    const base = sanitizeId(key);
    let id = base;
    for (let n = 2; hasOwn(nodes, id); n++) id = `${base.slice(0, limits.maxIdLength - 6)}.${n}`;
    setOwn(nodes, id, { id, type, props, ...(children ? { children } : {}) });
    count++;
    added.push(id);
    return id;
  };
  const notice = (key: string, text: string) => add(key, registry.has("Callout") ? "Callout" : "Text", { text });
  const drop = (id: string) => {
    for (const child of nodes[id]?.children ?? []) drop(child);
    delete nodes[id];
  };

  /** Runs the checks the surface will meet, so one bad component does not cost the whole surface. */
  const emit = (at: Instance, type: string, props: Props, kids?: readonly string[]): string => {
    const context = { limits, registry, policy: from.policy, allowStaged: true };
    const problem = validateNode({ id: "x", type, props }, "x", "x", context).find((d) => d.severity === "error");
    if (problem) throw new Refusal(problem.code, problem.message);
    if (!kids) return add(at.key, type, props);
    const permitted = registry.get(type)?.children ?? "none";
    const wrong = permitted === "any" ? undefined : kids.find((id) => permitted === "none" || !permitted.includes(nodes[id]!.type));
    if (wrong !== undefined) throw new Refusal("component.child-not-permitted", `"${type}" does not accept "${nodes[wrong]!.type}" children`);
    if (kids.length <= limits.maxChildren) return add(at.key, type, props, kids);
    report("a2ui.invalid", "error", `${kids.length} items are more than the limit of ${limits.maxChildren}; the rest are left out`, at.component.id);
    kids.slice(limits.maxChildren - 1).forEach(drop);
    return add(at.key, type, props, [...kids.slice(0, limits.maxChildren - 1), notice(`${at.key}-more`, OMITTED)]);
  };

  // --- Values ------------------------------------------------------------------------------

  const read = (place: Place): unknown => {
    if (place.host) {
      const found = resolvePointer(from.hostData, formatPointer(place.tokens), from.annotations);
      return found.state === "present" ? found.value : undefined;
    }
    let current = from.agentData;
    for (const token of place.tokens) {
      const next = step(current, token);
      if (next.kind !== "value") return undefined;
      current = next.value;
    }
    return current;
  };

  const readPath = (path: string, at: Instance, outbound: boolean): unknown => {
    const place = locate(path, at.scope);
    if (place.host && outbound) throw new Refusal("a2ui.untrusted", "Host data may not go into an event or a web address the agent wrote");
    if (place.host) hostReads++;
    if (!place.host && place.tokens.some((_, i) => known.has(inputKey({ host: false, tokens: place.tokens.slice(0, i + 1) })))) {
      report("a2ui.unsupported", "warning", "A value computed from an input uses its starting value and does not follow it", at.component.id);
    }
    return read(place);
  };

  /** The plain value of a dynamic one. An `outbound` value leaves the page: an event, or a web address. */
  const evaluate = (value: unknown, at: Instance, outbound = false, depth = 0): unknown => {
    if (depth > limits.maxPropDepth) throw new Refusal("a2ui.invalid", "A value is nested too deeply");
    const inner = (v: unknown) => evaluate(v, at, outbound, depth + 1);
    if (Array.isArray(value)) return value.map(inner);
    if (!isPlainObject(value)) return value;
    const path = pathOf(value);
    if (path !== undefined) return readPath(path, at, outbound);
    if (hasOwn(value, "@call")) {
      const args = isPlainObject(value["args"]) ? value["args"] : {};
      if (value["@call"] === "formatString") return interpolate(toText(inner(args["value"])), at, outbound);
      return call(value["@call"], (key) => (hasOwn(args, key) ? inner(args[key]) : undefined), at);
    }
    const out: Props = {};
    for (const key of Object.keys(value)) {
      if (key.startsWith("@") && !key.startsWith("@@")) throw new Refusal("a2ui.invalid", "Unknown @ directive");
      setOwn(out, key.replace(/^@@/, "@"), inner(value[key]));
    }
    return out;
  };

  const interpolate = (template: string, at: Instance, outbound: boolean): string => {
    const parsed = parseTemplate(template);
    if (!parsed) throw new Refusal("a2ui.unsupported", "The formatString syntax was not understood");
    const value = (e: Expression): unknown => {
      if (e.kind === "literal") return e.value;
      if (e.kind === "path") return readPath(e.path, at, outbound);
      return call(e.name, (key) => (hasOwn(e.args, key) ? value(e.args[key]!) : undefined), at);
    };
    return parsed.map((e) => toText(value(e))).join("").slice(0, limits.maxStringLength);
  };

  const call = (name: unknown, arg: (key: string) => unknown, at: Instance): unknown => {
    const all = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, arg(key)]));
    if (name === "@index") {
      if (at.index === undefined) throw new Refusal("a2ui.invalid", "@index is only for template items");
      const offset = arg("offset");
      return at.index + (typeof offset === "number" ? offset : 0);
    }
    if (name === "pluralize") return plural(all("value", "zero", "one", "two", "few", "many", "other"), format);
    const value = arg("value");
    let result: string | undefined;
    if (name === "formatNumber") result = formatDecimal({ ...all("decimals", "grouping"), value }, format);
    else if (name === "formatCurrency") result = formatDecimal({ ...all("decimals", "grouping"), value }, format, toText(arg("currency")));
    else if (name === "formatDate") result = formatDate(value, toText(arg("format")), format);
    else throw new Refusal("a2ui.unsupported", `The function "${toText(name).slice(0, 64)}" is not supported`);
    if (result === undefined && toText(value) !== "") report("a2ui.invalid", "warning", `${String(name)} could not format its value`, at.component.id);
    return result ?? toText(value);
  };

  /** Agent data that happens to look like one of our bindings must not become one. */
  const literal = <T>(value: T): T => {
    if (containsBinding(value)) throw new Refusal("a2ui.untrusted", "A value from the agent may not be a Parergon binding");
    return value;
  };

  const text = (value: unknown, at: Instance): string => toText(evaluate(value, at));
  /** A web address is the host's own or the agent's own: host data inside an agent's address would leave with it. */
  const address = (value: unknown, at: Instance): unknown => evaluate(value, at, pathOf(value) === undefined);
  const accessibleName = (at: Instance): string => {
    const a11y = at.component["@accessibility"];
    return isPlainObject(a11y) ? text(a11y["label"], at) : "";
  };

  /** What a child says in words, for a control that needs a name: a button's text, for instance. */
  const said = (id: unknown, at: Instance, depth = 0): string => {
    const child = typeof id === "string" && depth < 4 && ++visits < maxVisits ? components.get(id) : undefined;
    if (!child) return "";
    const inside: Instance = { ...at, component: child };
    if (child.component === "Text") return text(child["text"], inside).replace(/^\s*#{1,6}\s+/, "").replace(/[*`]/g, "").trim();
    if (child.component === "Icon") return accessibleName(inside) || readable(text(child["name"], inside));
    const kids = Array.isArray(child["children"]) ? child["children"] : [child["child"]];
    return kids.map((c) => said(c, at, depth + 1)).filter(Boolean).join(" ") || accessibleName(inside);
  };

  // --- Events and inputs -------------------------------------------------------------------

  /** A value for the agent: an input's current value, or something the agent itself sent. */
  const outbound = (value: unknown, at: Instance): unknown => {
    const path = pathOf(value);
    if (path !== undefined) {
      const place = locate(path, at.scope);
      const key = inputKey(place);
      const input = place.host ? undefined : known.get(key);
      if (input) return input.list ? [{ state: key }] : { state: key };
    }
    return literal(evaluate(value, at, true)) ?? null; // absent: say so, rather than send nothing
  };

  const event = (value: unknown, at: Instance) => {
    const e = isPlainObject(value) ? value["event"] : undefined;
    if (!isPlainObject(e) || typeof e["name"] !== "string") throw new Refusal("a2ui.unsupported", "Only event actions are supported");
    if (!(from.policy?.actions ?? []).includes(from.eventAction)) throw new Refusal("action.unknown", `The host has no "${from.eventAction}" action to receive events`);
    const context: Props = {};
    const given = isPlainObject(e["context"]) ? e["context"] : {};
    for (const key of Object.keys(given)) setOwn(context, key, outbound(given[key], at));
    // The pieces are checked one by one, but together they could spell a binding, and bring back what it reads.
    if (isBinding(context) || isStateRef(context)) throw new Refusal("a2ui.untrusted", "A value from the agent may not be a Parergon binding");
    const userMessage = e["userMessage"] === undefined ? {} : { userMessage: toText(evaluate(e["userMessage"], at, true)) };
    return { action: from.eventAction, payload: { name: e["name"], surfaceId: from.surfaceId, sourceComponentId: at.component.id, context, ...userMessage } };
  };

  /** An input's state key and starting value. A2UI binds inputs both ways; here they write local state. */
  const input = (at: Instance, list = false): { readonly stateKey: string; readonly start: unknown } => {
    const value = at.component["value"];
    const path = pathOf(value);
    if (path === undefined) return { stateKey: sanitizeId(`own.${at.key}`), start: evaluate(value, at) };
    const place = locate(path, at.scope);
    if (place.host) throw new Refusal("a2ui.untrusted", "An input may not write to host data");
    const stateKey = inputKey(place);
    if (stateKey.length > limits.maxIdLength) throw new Refusal("a2ui.invalid", "The data path is too long for an input");
    inputs.set(stateKey, { list });
    return { stateKey, start: read(place) };
  };

  // --- Components --------------------------------------------------------------------------

  const children = (value: unknown, at: Instance): string[] => {
    if (Array.isArray(value)) return value.flatMap((id) => expand(id, at.scope, at.index, at) ?? []);
    if (!isPlainObject(value) || typeof value["path"] !== "string") throw new Refusal("a2ui.invalid", "Invalid children");
    const list = locate(value["path"], at.scope);
    const items = read(list) ?? [];
    if (!Array.isArray(items)) throw new Refusal("a2ui.invalid", "A template needs a list");
    const out: string[] = [];
    for (let i = 0; i < items.length && !full; i++) {
      const id = expand(value["componentId"], { host: list.host, tokens: [...list.tokens, String(i)] }, i, at);
      if (id !== undefined) out.push(id);
    }
    return out;
  };

  /** Reports the properties that have no effect here. */
  const onlyUses = (at: Instance, ...used: string[]) => {
    for (const key of Object.keys(at.component)) {
      if (ENVELOPE.has(key) || used.includes(key)) continue;
      if (key === "@checks") report("a2ui.unsupported", "warning", "Input checks are not run: check what the event sends", at.component.id, key);
      else report("a2ui.unsupported", "info", "This property has no effect", at.component.id, key);
    }
  };

  /** A component from A2UI's basic catalog. Undefined: nothing to show, or not yet. */
  const basic = (at: Instance): string | undefined => {
    const c = at.component;
    const optional = (key: string) => (c[key] === undefined ? "" : text(c[key], at));
    const name = () => optional("label") || accessibleName(at) || readable(c.id);
    switch (c.component) {
      case "Text": {
        onlyUses(at, "text", "variant");
        const tone = c["variant"] === "caption" ? { tone: "muted" } : {};
        const path = pathOf(c["text"]);
        if (path !== undefined) {
          const place = locate(path, at.scope);
          const key = inputKey(place);
          if (!place.host && known.get(key)?.list === false) return emit(at, "Text", { text: { state: key }, ...tone });
          if (place.host && typeof read(place) === "string") return emit(at, "Text", { text: { path: formatPointer(place.tokens) }, ...tone });
        }
        const reads = hostReads;
        const value = text(c["text"], at);
        if (value.trim() === "") return undefined;
        const mixed = hostReads > reads && (LINK.test(value) || value.includes("@")); // a link could carry the host data away
        return MARKDOWN.test(value) && !mixed ? emit(at, "Markdown", { text: value }) : emit(at, "Text", { text: value, ...tone });
      }
      case "Image": {
        onlyUses(at, "url", "description", "variant");
        const src = toText(address(c["url"], at));
        if (!src && !ended) return undefined;
        const alt = optional("description") || accessibleName(at);
        if (!alt) report("a2ui.unsupported", "warning", "The image has no description for people who cannot see it", c.id);
        const size = c["variant"] === "icon" || c["variant"] === "avatar" ? { size: "small" } : c["variant"] === "smallFeature" ? { size: "medium" } : {};
        return emit(at, "Image", { src, alt, ...size });
      }
      case "Icon": {
        const label = accessibleName(at);
        if (label) return emit(at, "Text", { text: label });
        report("a2ui.unsupported", "info", "Icons are not drawn", c.id);
        return undefined;
      }
      case "Video":
      case "AudioPlayer": {
        onlyUses(at, "url", "description");
        const href = toText(address(c["url"], at));
        if (!href && !ended) return undefined;
        report("a2ui.adapted", "info", `${c.component} is shown as a link`, c.id);
        return emit(at, "Citation", { label: optional("description") || accessibleName(at) || (c.component === "Video" ? "Open the video" : "Open the audio"), href });
      }
      case "Row": {
        const align = c["align"];
        const justify = typeof c["justify"] === "string" && hasOwn(JUSTIFY, c["justify"]) ? { justify: JUSTIFY[c["justify"]] } : undefined;
        onlyUses(at, "children", "align", ...(justify ? ["justify"] : []));
        return emit(at, "Row", { ...(align === "start" || align === "center" || align === "end" ? { align } : {}), ...justify }, children(c["children"], at));
      }
      case "Column":
      case "List":
        onlyUses(at, "children");
        return emit(at, "Stack", { gap: "sm" }, children(c["children"], at));
      case "Card":
        onlyUses(at, "child");
        return emit(at, "Card", {}, children([c["child"]], at));
      case "Divider":
        onlyUses(at, "axis");
        return emit(at, "Divider", {});
      case "Tabs": {
        onlyUses(at, "tabs");
        const tabs = Array.isArray(c["tabs"]) ? c["tabs"].filter(isPlainObject) : [];
        const shown = tabs.flatMap((tab) => {
          const id = expand(tab["child"], at.scope, at.index, at);
          return id === undefined ? [] : [{ id, title: text(tab["title"], at) }];
        });
        return emit(at, "Tabs", { labels: shown.map((tab) => tab.title) }, shown.map((tab) => tab.id));
      }
      case "Modal":
        onlyUses(at, "trigger", "content");
        report("a2ui.adapted", "info", "The dialog is shown as a section that opens in place", c.id);
        return emit(at, "Accordion", { title: said(c["trigger"], at) || "More" }, children([c["content"]], at));
      case "Button": {
        onlyUses(at, "child", "action", "variant");
        const label = said(c["child"], at) || accessibleName(at);
        if (!label && !ended) return undefined;
        const onPress = event(c["action"], at);
        return emit(at, "Button", { label: label || readable(onPress.payload.name), onPress, variant: c["variant"] === "primary" ? "primary" : "secondary" });
      }
      case "CheckBox": {
        onlyUses(at, "label", "value");
        const { stateKey, start } = input(at);
        return emit(at, "Checkbox", { label: name(), stateKey, defaultValue: start === true });
      }
      case "Slider": {
        onlyUses(at, "label", "value", "min", "max", "steps");
        const { stateKey, start } = input(at);
        const min = typeof c["min"] === "number" ? c["min"] : 0;
        const max = typeof c["max"] === "number" ? c["max"] : 100;
        const steps = typeof c["steps"] === "number" && c["steps"] > 0 ? c["steps"] : 100;
        return emit(at, "Slider", { label: name(), min, max, step: (max - min) / steps || 1, stateKey, defaultValue: typeof start === "number" ? start : min });
      }
      case "ChoicePicker": {
        onlyUses(at, "label", "value", "options", "variant");
        if (c["variant"] === "multipleSelection") throw new Refusal("a2ui.unsupported", "Choosing several options is not supported");
        const { stateKey, start } = input(at, true);
        const options = (Array.isArray(c["options"]) ? c["options"] : []).filter(isPlainObject).map((o) => ({ label: text(o["label"], at), value: text(o["value"], at) }));
        const chosen: unknown = Array.isArray(start) ? start[0] : start;
        return emit(at, "Select", { label: name(), options, stateKey, ...(typeof chosen === "string" ? { defaultValue: chosen } : {}) });
      }
      case "TextField": {
        onlyUses(at, "label", "value", "placeholder", "variant");
        // A model that can draw a password box can phish with it.
        if (c["variant"] === "obscured") throw new Refusal("a2ui.untrusted", "A generated surface may not ask for a password", "A password field was left out. Never type a password into an answer.");
        const { stateKey, start } = input(at);
        const kind = c["variant"] === "longText" ? "multiline" : c["variant"] === "number" ? "number" : "text";
        const placeholder = optional("placeholder");
        return emit(at, "TextField", { label: name(), kind, stateKey, defaultValue: toText(start), ...(placeholder ? { placeholder } : {}) });
      }
      case "DateTimeInput": {
        onlyUses(at, "label", "value", "enableDate", "enableTime");
        const { stateKey, start } = input(at);
        const time = c["enableTime"] === true;
        const date = c["enableDate"] === true || !time;
        const [kind, pattern] = date && time ? ["datetime-local", "yyyy-MM-dd'T'HH:mm"] : date ? ["date", "yyyy-MM-dd"] : ["time", "HH:mm"];
        return emit(at, "TextField", { label: name(), kind, stateKey, defaultValue: formatDate(start, pattern!, format) ?? toText(start) });
      }
      default:
        throw new Refusal("a2ui.unsupported", `"${c.component.slice(0, 64)}" is not in the basic catalog`);
    }
  };

  /** A component from the host's own registry, where the figures are. */
  const own = (at: Instance): string => {
    const c = at.component;
    const definition = registry.get(c.component);
    if (!definition) throw new Refusal("component.unknown", `Unknown component "${c.component.slice(0, 64)}"`);
    const props: Props = {};
    for (const key of Object.keys(c)) {
      if (ENVELOPE.has(key) || key === "children" || key === "child") continue;
      if (key.startsWith("@")) {
        report("a2ui.unsupported", "warning", "This property has no effect", c.id, key);
        continue;
      }
      const path = pathOf(c[key]);
      const place = path === undefined ? undefined : locate(path, at.scope);
      if (definition.actionProps?.includes(key)) setOwn(props, key, event(c[key], at));
      else if (definition.requiresBindings?.includes(key)) {
        const named = c[key] as Props;
        const pointers: Props = {};
        for (const name of isPlainObject(named) ? Object.keys(named) : [""]) {
          const inner = pathOf(named[name]);
          const found = inner === undefined ? undefined : locate(inner, at.scope);
          if (!found?.host) throw new Refusal("a2ui.untrusted", `"${key}" ${UNBOUND}`, LEFT_OUT);
          setOwn(pointers, name, { path: formatPointer(found.tokens) });
        }
        setOwn(props, key, pointers);
      } else if (place?.host && isBindableProp(definition, key)) setOwn(props, key, { path: formatPointer(place.tokens) });
      else if (definition.requiresBinding?.includes(key)) {
        throw new Refusal("a2ui.untrusted", `"${key}" ${UNBOUND}`, LEFT_OUT);
      } else {
        const reads = hostReads;
        const value = literal(definition.urlProps?.includes(key) ? address(c[key], at) : evaluate(c[key], at));
        if (path === undefined && hostReads > reads && (mayLink(value) || (c.component === "Markdown" && String(value).includes("@")))) throw new Refusal("a2ui.untrusted", "Host data may not be mixed into text that holds a link");
        // Inputs bound to the data model keep their keys to themselves: an event may send those back.
        if (key === "stateKey" && /^in(_|$)/.test(String(value))) throw new Refusal("a2ui.untrusted", "That state key is reserved");
        setOwn(props, key, value);
      }
    }
    const kids = c["children"] ?? (c["child"] === undefined ? undefined : [c["child"]]);
    return emit(at, c.component, props, kids === undefined ? undefined : children(kids, at));
  };

  const expand = (id: unknown, scope: Place, index: number | undefined, parent?: Instance): string | undefined => {
    if (full) return undefined;
    const name = typeof id === "string" ? id : "";
    const path = parent?.path ?? [];
    const indexes = scope.tokens.filter(isArrayIndex).join(".");
    const key = `${name || "part"}${indexes && `:${indexes}`}`;
    const component = components.get(name);
    if (!component) {
      if (!ended) return undefined;
      report("a2ui.invalid", "error", "A component was named but never sent", name || parent?.component.id);
      return notice(key, OMITTED);
    }
    if (count >= room || ++visits > maxVisits) {
      full = true;
      report("a2ui.invalid", "error", `The surface is limited to ${limits.maxNodes} components; the rest are left out`);
      return notice("truncated", OMITTED);
    }
    const before = added.length;
    try {
      if (path.includes(name)) throw new Refusal("a2ui.invalid", "A component contains itself");
      if (path.length + 1 >= limits.maxDepth) throw new Refusal("a2ui.invalid", `Components are nested deeper than ${limits.maxDepth}`);
      const at: Instance = { component, key, scope, index, path: [...path, name] };
      const catalog = component["@catalogId"] ?? from.catalogId;
      if (catalog === from.ownCatalog) return own(at);
      if (catalog === A2UI_BASIC_CATALOG) return basic(at);
      throw new Refusal("a2ui.unsupported", "The component's catalog is not supported");
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      // What it already added would be left without a parent: the component goes as a whole.
      for (const gone of added.splice(before)) delete nodes[gone];
      report(error.code, "error", error.message, name);
      return notice(key, error.notice);
    }
  };

  const rootId = components.size > 0 && (components.has("root") || ended) ? expand("root", ROOT, undefined) : undefined;

  if (ended) {
    const placed = new Set<unknown>(["root"]);
    for (const id of placed) {
      const component = typeof id === "string" ? components.get(id) : undefined;
      if (component) for (const next of references(component)) placed.add(next);
    }
    for (const id of components.keys()) if (!placed.has(id)) report("a2ui.unsupported", "info", "A component was sent but is not in the final surface", id);
  }
  return { surface: rootId === undefined ? undefined : { id: from.surfaceId, revision: from.revision, rootId, nodes }, diagnostics: [...diagnostics.values()], inputs };
}
