/**
 * A2UI 1.0 → NormalizedMessageInput adapter (PRD P14, ADR-020). A declared subset: what it does
 * not honour is reported, and a component it leaves out is replaced by a short notice.
 *
 * In A2UI the agent sends the data as well as the layout. Here the two stay apart by construction:
 * message data holds host data only, and a value the agent sent can only become literal text.
 * Figures must be bound, so a number from the agent cannot become one. The agent reads host data
 * under `/host`, cannot write there, and cannot have it sent back to itself in an event.
 */
import { isArrayIndex } from "../bindings/pointer.js";
import { diag, type Diagnostic, type DiagnosticCode, type DiagnosticSeverity } from "../protocol/diagnostics.js";
import { BLOCKED_KEYS, checkJsonValue, hasOwn, isPlainObject, isValidId } from "../protocol/guards.js";
import { resolveLimits, type Limits, type Policy } from "../protocol/limits.js";
import type { DataAnnotations, JsonValue, Part } from "../protocol/types.js";
import type { Registry } from "../registry/registry.js";
import type { NormalizedMessageInput } from "../stream/message.js";
import { A2UI_HOST_PATH, convertSurface, locate, ROOT, type A2UIComponent, type Converted, type Place } from "./a2ui-convert.js";
import { sanitizeId } from "./ai-sdk.js";

export { A2UI_BASIC_CATALOG, A2UI_HOST_PATH } from "./a2ui-convert.js";
export const A2UI_VERSION = "1.0";
/** Give agents this catalog id to let them use the components in your own registry. */
export const PARERGON_A2UI_CATALOG = "https://github.com/Kesh3805/parergon/a2ui/v1";

export interface A2UIOptions {
  /** The registry that will render the result (`registryFromCatalog(catalog)`). */
  readonly registry: Registry;
  /** The provider's policy. Its `actions` must name `eventAction`, or buttons are left out. */
  readonly policy?: Policy;
  readonly messageId?: string;
  /** Trusted data, and the only source of figures. Agents read it under `/host`. */
  readonly hostData?: JsonValue;
  readonly annotations?: DataAnnotations;
  /** The host action that receives every A2UI event, as an `A2UIEvent`. Default "a2ui". */
  readonly eventAction?: string;
  /** The catalog id that stands for your registry. Default PARERGON_A2UI_CATALOG. */
  readonly catalogId?: string;
  /** For A2UI's formatting functions. Default "en-US". */
  readonly locale?: string;
  /** For instants with an offset. Default: the runtime's zone. */
  readonly timeZone?: string;
  readonly limits?: Partial<Limits>;
}

/** What the event action receives: A2UI's `action` message without its timestamp. */
export interface A2UIEvent {
  readonly name: string;
  readonly surfaceId: string;
  readonly sourceComponentId: string;
  readonly context: { readonly [key: string]: unknown };
  readonly userMessage?: string;
}

export interface A2UIResult {
  readonly message: NormalizedMessageInput;
  /** Everything refused, left out or shown differently. */
  readonly diagnostics: readonly Diagnostic[];
}

export interface A2UISession {
  /** Applies one message from the agent, or several in order. Input is untrusted. */
  readonly push: (message: unknown) => void;
  readonly setHostData: (data: JsonValue | undefined, annotations?: DataAnnotations) => void;
  /** The agent has finished: what never arrived is now reported instead of awaited. */
  readonly end: () => void;
  /** The message so far. Surfaces that did not change keep their identity. */
  readonly snapshot: () => A2UIResult;
}

interface SurfaceState {
  readonly id: string;
  readonly catalogId: string | undefined;
  readonly components: Map<string, A2UIComponent>;
  data: unknown;
  revision: number;
  converted: Converted | undefined;
}

const MAX_NOTES = 200;

/** Writes at a pointer, creating what is missing; `null` deletes. Undefined: the path cannot hold it. */
function upsert(root: unknown, tokens: readonly string[], value: unknown): { readonly value: unknown } | undefined {
  const [token, ...rest] = tokens;
  if (token === undefined) return { value };
  const deletes = rest.length === 0 && value === null;
  if (Array.isArray(root)) {
    const index = Number(token);
    if (!isArrayIndex(token) || index > root.length) return undefined;
    const item = upsert(root[index], rest, value);
    if (!item) return undefined;
    const copy = root.slice();
    if (deletes) copy.splice(index, 1);
    else copy[index] = item.value;
    return { value: copy };
  }
  const copy: Record<string, unknown> = { ...(isPlainObject(root) ? root : {}) };
  if (deletes) delete copy[token];
  else {
    const item = upsert(hasOwn(copy, token) ? copy[token] : undefined, rest, value);
    if (!item) return undefined;
    Object.defineProperty(copy, token, { value: item.value, enumerable: true, writable: true, configurable: true });
  }
  return { value: copy };
}

export function createA2UISession(options: A2UIOptions): A2UISession {
  const limits = resolveLimits(options.limits);
  const surfaces = new Map<string, SurfaceState>();
  const notes: Diagnostic[] = [];
  let hostData = options.hostData;
  let annotations = options.annotations;
  let ended = false;

  const note = (code: DiagnosticCode, severity: DiagnosticSeverity, message: string, surfaceId?: string) => {
    if (notes.length < MAX_NOTES) notes.push(diag(code, severity, message, surfaceId === undefined ? undefined : { surfaceId: sanitizeId(surfaceId) }));
  };
  const invalid = (message: string, surfaceId?: string) => note("a2ui.invalid", "error", message, surfaceId);
  const changed = (surface: SurfaceState) => {
    surface.revision++;
    surface.converted = undefined;
  };

  const addComponents = (surface: SurfaceState, list: unknown) => {
    if (!Array.isArray(list)) return invalid("components must be a list", surface.id);
    changed(surface);
    for (const c of list as unknown[]) {
      const valid = isPlainObject(c) && checkJsonValue(c, limits) === undefined && typeof c["id"] === "string" && c["id"] !== "" && !BLOCKED_KEYS.has(c["id"]) && typeof c["component"] === "string" && c["component"] !== "Surface";
      if (!valid) invalid("A component was not valid and was ignored", surface.id);
      else if (surface.components.size >= limits.maxNodes && !surface.components.has(c["id"] as string)) return invalid(`More than ${limits.maxNodes} components; the rest were ignored`, surface.id);
      else surface.components.set(c["id"] as string, c as A2UIComponent);
    }
  };

  const setData = (surface: SurfaceState, path: unknown, value: unknown) => {
    if (value === undefined || checkJsonValue(value, limits) !== undefined) return invalid("The data is not JSON or is too large", surface.id);
    let place: Place;
    try {
      place = locate(path === undefined ? "/" : (path as string), ROOT);
    } catch {
      return invalid("Invalid data path", surface.id);
    }
    const hides = place.tokens.length === 0 && isPlainObject(value) && hasOwn(value, A2UI_HOST_PATH.slice(1));
    if (place.host || hides) note("a2ui.untrusted", "error", `The agent may not write to ${A2UI_HOST_PATH}: it holds host data`, surface.id);
    if (place.host) return;
    const next = upsert(surface.data, place.tokens, value);
    if (!next || checkJsonValue(next.value, limits) !== undefined) return invalid("The data could not be placed at its path", surface.id);
    surface.data = next.value;
    changed(surface);
  };

  const create = (id: string, body: { readonly [key: string]: unknown }) => {
    if (surfaces.has(id)) return invalid("The surface already exists: it must be deleted first", id);
    if (surfaces.size >= limits.maxSurfacesPerMessage) return invalid("Too many surfaces", id);
    if (!isValidId(id, limits)) return invalid("The surfaceId has characters that are not supported, or is too long", id);
    const surface: SurfaceState = { id, catalogId: typeof body["catalogId"] === "string" ? body["catalogId"] : undefined, components: new Map(), data: {}, revision: 0, converted: undefined };
    surfaces.set(id, surface);
    if (body["sendDataModel"] === true) note("a2ui.unsupported", "info", "sendDataModel has no effect: an event sends only its own context", id);
    if (body["dataModel"] !== undefined) setData(surface, undefined, body["dataModel"]);
    if (body["components"] !== undefined) addComponents(surface, body["components"]);
  };

  const apply = (message: unknown) => {
    if (ended) return invalid("A message arrived after the end");
    if (!isPlainObject(message)) return invalid("A message was not an object");
    if (message["version"] !== A2UI_VERSION) return invalid(`Only A2UI ${A2UI_VERSION} messages are supported`);
    const kinds = Object.keys(message).filter((key) => key !== "version");
    const kind = kinds[0] ?? "";
    const body = message[kind];
    if (kinds.length !== 1 || !isPlainObject(body)) return invalid("A message must hold exactly one instruction");
    if (!["createSurface", "updateComponents", "updateDataModel", "deleteSurface"].includes(kind)) return note("a2ui.unsupported", "warning", `The message "${kind.slice(0, 64)}" is not supported`);
    const id = body["surfaceId"];
    if (typeof id !== "string") return invalid("A message had no surfaceId");
    if (kind === "createSurface") return create(id, body);
    if (kind === "deleteSurface") return void surfaces.delete(id); // an unknown surface is not an error in A2UI
    const surface = surfaces.get(id);
    if (!surface) return invalid("The surface does not exist", id);
    if (kind === "updateComponents") addComponents(surface, body["components"]);
    else setData(surface, body["path"], body["value"]);
  };

  const convertAgain = () => {
    for (const surface of surfaces.values()) surface.converted = undefined;
  };

  return {
    push: (message) => (Array.isArray(message) ? message.forEach(apply) : apply(message)),
    setHostData(data, next) {
      hostData = data;
      annotations = next;
      convertAgain();
    },
    end() {
      ended = true;
      convertAgain();
    },
    snapshot() {
      const parts: Part[] = [];
      const diagnostics = [...notes];
      for (const surface of surfaces.values()) {
        surface.converted ??= convertSurface({
          surfaceId: surface.id,
          revision: surface.revision,
          catalogId: surface.catalogId,
          components: surface.components,
          agentData: surface.data,
          hostData,
          annotations,
          registry: options.registry,
          policy: options.policy,
          limits,
          format: { locale: options.locale ?? "en-US", timeZone: options.timeZone },
          eventAction: options.eventAction ?? "a2ui",
          ownCatalog: options.catalogId ?? PARERGON_A2UI_CATALOG,
          ended,
        });
        diagnostics.push(...surface.converted.diagnostics);
        if (surface.converted.surface) parts.push({ type: "surface", id: surface.id, surface: surface.converted.surface });
      }
      const message: NormalizedMessageInput = {
        id: sanitizeId(options.messageId ?? "a2ui"),
        status: ended ? "complete" : "streaming",
        parts,
        ...(hostData === undefined ? {} : { data: hostData }),
        ...(annotations === undefined ? {} : { annotations }),
      };
      return { message, diagnostics };
    },
  };
}

/** Converts a finished list of A2UI messages. For a live stream use `createA2UISession`. */
export function fromA2UI(messages: readonly unknown[], options: A2UIOptions): A2UIResult {
  const session = createA2UISession(options);
  session.push(messages);
  session.end();
  return session.snapshot();
}
