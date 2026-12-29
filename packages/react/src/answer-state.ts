/** What an answer is at this moment, whoever draws it: our own message or an app's (`headless.tsx`). It draws nothing. */
import {
  compose,
  computeFrame,
  isFrameCurrent,
  validateSurface,
  DEFAULT_LIMITS,
  messageFromText,
  normalizeMessage,
  readerChanges,
  placeSurface,
  type DataAnnotations,
  type DataDescriptor,
  type Diagnostic,
  type EngineStore,
  type Frame,
  type FrameContext,
  type JsonValue,
  type Message,
  type NormalizedMessageInput,
  type Surface,
  type Policy,
  type ReaderChange,
  type Registry,
  type UrlPolicy,
} from "@parergon/core";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { HostAction, ProviderValue } from "./types.js";

/** What the app has said about every message. */
export type Host = Pick<ProviderValue, "policy" | "onDiagnostic"> & { readonly registry: Registry };

/** What an app says once, for every answer. */
export interface HostOptions {
  readonly actions?: { readonly [name: string]: HostAction };
  readonly url?: UrlPolicy;
  /** Fields of your data that hold money in cents, such as `["amount"]`, when their names do not say so. As `policy.cents`. */
  readonly cents?: readonly string[];
  readonly onDiagnostic?: (d: Diagnostic) => void;
}

export function useHost({ actions, url, cents, onDiagnostic }: { readonly [K in keyof HostOptions]: HostOptions[K] | undefined }): Pick<ProviderValue, "policy" | "actions" | "onDiagnostic"> {
  // Policy identity depends on content, not object identity, so inline props don't invalidate caches.
  const actionKey = Object.keys(actions ?? {}).sort().join("\u0000");
  const rest = JSON.stringify({ url, cents });
  const policy = useMemo<Policy>(() => ({ actions: actionKey === "" ? [] : actionKey.split("\u0000"), ...(JSON.parse(rest) as Policy) }), [actionKey, rest]);
  // Hosts usually pass these inline. Nodes read the latest ones when they act, so a new function
  // each render does not re-render every component on the page.
  const latest = useRef({ actions, onDiagnostic });
  useEffect(() => {
    latest.current = { actions, onDiagnostic };
  });
  // Each is looked up as it is used, so what a node holds is never an older one. One just added is not in `latest` until this render is over.
  const stableActions = useMemo(
    () => Object.defineProperties({}, Object.fromEntries((policy.actions ?? []).map((name) => [name, { enumerable: true, get: () => latest.current.actions?.[name] ?? actions?.[name] }]))) as { readonly [name: string]: HostAction },
    [policy],
  );
  const report = useMemo(() => (d: Diagnostic) => latest.current.onDiagnostic?.(d), []);
  return { policy, actions: stableActions, onDiagnostic: report };
}

export interface Answer {
  /** Undefined until there is one, or when what came could not be read at all. */
  readonly message: Message | undefined;
  /** The words of a message that could not be read. */
  readonly text: string;
  readonly getFrame: (surface: Surface) => Frame;
  readonly setState: (surfaceId: string, key: string, value: unknown) => void;
}

export type ParergonMode = "markdown" | "auto" | "planned";

/** Either a message, or a store and which of its messages to show. */
export type ParergonMessageProps = CommonProps &
  (
    | {
        /** A plain string, or a whole message. */
        readonly message?: string | NormalizedMessageInput;
        readonly store?: undefined;
        readonly messageId?: undefined;
      }
    | {
        /** Streaming: a store fed by the host's transport. */
        readonly store: EngineStore;
        readonly messageId: string;
        readonly message?: undefined;
      }
  );

interface CommonProps {
  /** Id used for string input. Default "message". */
  readonly id?: string;
  /** For string input: whether more text is still arriving. */
  readonly streaming?: boolean;
  /** Trusted host data (tool results). Always wins over data in the message or stream. */
  readonly data?: JsonValue | object;
  readonly annotations?: DataAnnotations;
  /** What the host data is: automatic mode presents it (PRD §8), and every mode shows the `provenance` it names. */
  readonly descriptors?: readonly DataDescriptor[];
  /** markdown: text only · auto (default): planned surfaces, else composed from descriptors · planned: given surfaces only. */
  readonly mode?: ParergonMode;
  readonly onDiagnostic?: (d: Diagnostic) => void;
  /** Called when the reader changes something in the answer, with everything that is now not as it started. `changesForModel` puts it in words for the next question. */
  readonly onChange?: (changes: readonly ReaderChange[]) => void;
  readonly className?: string;
}

const COMPOSED_SURFACE_ID = "parergon-auto";

interface Resolved {
  readonly message: Message | undefined;
  readonly diagnostics: readonly Diagnostic[];
  readonly fallbackText: string;
}

function textOf(input: unknown): string {
  if (typeof input === "string") return input;
  const parts = (input as { parts?: unknown } | null)?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p: { type?: unknown; text?: unknown } | null | undefined) => (p?.type === "text" && typeof p.text === "string" ? p.text : ""))
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Automatic mode: composes a surface from descriptors when the message has none. Composition only
 * asks whether prose is present, not what it says, so streaming text does not compose again.
 */
function useAutoSurface(message: Message | undefined, mode: ParergonMode, descriptors: readonly DataDescriptor[] | undefined): { readonly message: Message | undefined; readonly diagnostics: readonly Diagnostic[] } {
  const wanted = message !== undefined && mode === "auto" && (descriptors?.length ?? 0) > 0 && !message.parts.some((p) => p.type === "surface");
  const prose = message?.parts.some((p) => p.type === "text" && p.text.trim() !== "") ?? false;
  const id = message?.id;
  const data = message?.data;
  const composed = useMemo(
    () => (wanted ? compose({ messageId: id!, data, descriptors: descriptors!, text: prose ? "prose" : "", surfaceId: COMPOSED_SURFACE_ID }) : undefined),
    [wanted, id, data, descriptors, prose],
  );
  return useMemo(() => {
    if (!message || !composed?.surface) return { message, diagnostics: composed?.diagnostics ?? NO_DIAGNOSTICS };
    return { message: placeSurface(message, composed.surface, descriptors!), diagnostics: composed.diagnostics };
  }, [message, composed, descriptors]);
}

type LocalState = Pick<FrameContext, "state" | "stateVersion">;

/** Resolves surfaces outside a store, reusing each surface's last frame. */
function useFrames(message: Message | undefined, context: Omit<FrameContext, keyof LocalState>, localState: (surfaceId: string) => LocalState) {
  const previous = useRef(new Map<string, Frame>());
  return (surface: Surface): Frame => {
    const full = { ...context, ...localState(surface.id) };
    const cached = previous.current.get(surface.id);
    if (cached && isFrameCurrent(cached, message!, surface, full)) return cached;
    const frame = computeFrame(message!, surface, full, cached);
    previous.current.set(surface.id, frame);
    return frame;
  };
}

const NO_STATE: { readonly [key: string]: unknown } = Object.freeze({});
const NO_DIAGNOSTICS: readonly Diagnostic[] = Object.freeze([]);

export function useDiagnostics(diagnostics: readonly Diagnostic[], local: ((d: Diagnostic) => void) | undefined, { onDiagnostic }: Pick<Host, "onDiagnostic">) {
  // Latest callbacks via a ref: inline handlers (which may set state) must not re-emit diagnostics.
  const callbacks = useRef({ local, onDiagnostic });
  useEffect(() => {
    callbacks.current = { local, onDiagnostic };
  });
  // Report each problem once while it lasts. Hosts often rebuild message objects on every render;
  // keying by identity would report again (and loop, if the handler sets state).
  const key = diagnostics.length === 0 ? "[]" : JSON.stringify(diagnostics);
  const reported = useRef(new Set<string>());
  useEffect(() => {
    const now = new Map((JSON.parse(key) as Diagnostic[]).map((d) => [JSON.stringify(d), d]));
    const before = reported.current;
    reported.current = new Set(now.keys());
    for (const [id, d] of now) {
      if (before.has(id)) continue;
      callbacks.current.local?.(d);
      callbacks.current.onDiagnostic?.(d);
    }
  }, [key]);
}

/** Non-streaming input: normalization and frames are pure functions of props (SSR/hydration safe). */
export function useSnapshot({ message: input = "", id = "message", streaming = false, data, annotations, descriptors, mode = "auto", onDiagnostic }: ParergonMessageProps, host: Host): Answer {
  const { registry, policy } = host;
  const resolved = useMemo<Resolved>(() => {
    const raw: unknown = typeof input === "string" ? messageFromText(id, input, streaming ? "streaming" : "complete") : input;
    const withHost =
      raw && typeof raw === "object" && (data !== undefined || annotations !== undefined)
        ? { ...(raw as object), ...(data !== undefined ? { data } : {}), ...(annotations !== undefined ? { annotations } : {}) }
        : raw;
    const result = normalizeMessage(withHost, { limits: DEFAULT_LIMITS, registry, policy });
    if (!result.ok) return { message: undefined, diagnostics: result.diagnostics, fallbackText: textOf(input) };
    return { message: result.message, diagnostics: result.diagnostics, fallbackText: "" };
  }, [input, id, streaming, data, annotations, registry, policy]);
  const auto = useAutoSurface(resolved.message, mode, descriptors);

  // Local interaction state, reset when the message identity changes (P07).
  const messageKey = resolved.message?.id;
  const [local, setLocal] = useState<{ owner: string | undefined; surfaces: { [surfaceId: string]: { values: { [k: string]: unknown }; version: number } } }>({ owner: messageKey, surfaces: {} });
  const surfacesState = local.owner === messageKey ? local.surfaces : {};
  const getFrame = useFrames(auto.message, { registry, policy, limits: DEFAULT_LIMITS }, (surfaceId) => ({ state: surfacesState[surfaceId]?.values ?? NO_STATE, stateVersion: surfacesState[surfaceId]?.version ?? 0 }));
  const setState = useCallback(
    (surfaceId: string, key: string, value: unknown) =>
      setLocal((prev) => {
        const surfaces = prev.owner === messageKey ? prev.surfaces : {};
        const current = surfaces[surfaceId];
        return { owner: messageKey, surfaces: { ...surfaces, [surfaceId]: { values: { ...(current?.values ?? {}), [key]: value }, version: (current?.version ?? 0) + 1 } } };
      }),
    [messageKey],
  );

  useDiagnostics([...resolved.diagnostics, ...auto.diagnostics], onDiagnostic, host);
  return { message: auto.message, text: resolved.fallbackText, getFrame, setState };
}

/**
 * A store made without this provider's registry has not checked its surfaces against the catalog
 * that will render them (no registry at all means no component, binding or action checks). They are
 * checked here instead, so a forgotten option cannot switch validation off.
 */
function useCheckedSurfaces(message: Message | undefined, store: EngineStore, { registry, policy }: Host): { readonly message: Message | undefined; readonly diagnostics: readonly Diagnostic[] } {
  const trusted = store.config.registry === registry;
  const { limits } = store.config;
  const results = useMemo(() => ({ registry, policy, limits, of: new WeakMap<Surface, ReturnType<typeof validateSurface>>() }), [registry, policy, limits]);
  return useMemo(() => {
    if (!message || trusted) return { message, diagnostics: NO_DIAGNOSTICS };
    const diagnostics: Diagnostic[] = [];
    const refused = [...(message.refused ?? [])];
    let kept = 0;
    const parts = message.parts.filter((part) => {
      if (part.type !== "surface") return (kept += 1) > 0;
      let result = results.of.get(part.surface);
      if (!result) {
        result = validateSurface(part.surface, { limits: results.limits, registry: results.registry, policy: results.policy, allowStaged: true, messageId: message.id });
        results.of.set(part.surface, result);
      }
      if (result.ok) kept += 1;
      else {
        diagnostics.push(...result.diagnostics);
        refused.push({ id: part.id, at: kept });
      }
      return result.ok;
    });
    return { message: parts.length < message.parts.length ? { ...message, parts, refused } : message, diagnostics };
  }, [message, trusted, results]);
}

/** Streaming input: subscribes to a host-fed store (events, revisions, resync). */
export function useStored({ store, messageId: id, data, annotations, descriptors, mode = "auto", onDiagnostic }: Extract<ParergonMessageProps, { readonly store: EngineStore }>, host: Host): Answer {
  const { registry, policy } = host;
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  // This message's own version: a token for another one is no work here.
  const version = () => store.getVersion(id);
  useSyncExternalStore(subscribe, version, version);
  const stored = store.getMessage(id);
  // Host data is laid over the message, not written into the store: whatever the stream sends later,
  // or a resync replaces, the host's values are what is shown.
  const overridden = data !== undefined || annotations !== undefined;
  const message = useMemo(() => (stored && overridden ? { ...stored, data: data === undefined ? stored.data : (data as JsonValue), annotations: annotations ?? stored.annotations } : stored), [stored, overridden, data, annotations]);
  const checked = useCheckedSurfaces(message, store, host);
  const auto = useAutoSurface(checked.message, mode, descriptors);
  const resolve = useFrames(auto.message, { registry, policy, limits: store.config.limits }, (surfaceId) => ({ state: store.getLocalState(id, surfaceId) }));
  const setState = useCallback((surfaceId: string, key: string, value: unknown) => void store.setLocalState(id, surfaceId, key, value as JsonValue), [store, id]);
  useDiagnostics([...store.getDiagnostics(id), ...checked.diagnostics, ...auto.diagnostics], onDiagnostic, host);
  const getFrame = (surface: Surface): Frame => (!overridden && store.config.registry === registry && store.getFrame(id, surface.id)) || resolve(surface);
  return { message: auto.message, text: "", getFrame, setState };
}

/** Says what the reader changed, once for each change and not for a redraw. Nothing is worked out unless somebody listens. */
function useChanges(frames: ReadonlyMap<string, Frame>, onChange: ParergonMessageProps["onChange"]): void {
  const said = useRef("[]");
  useEffect(() => {
    if (!onChange) return;
    const changes = readerChanges(frames.values());
    const now = JSON.stringify(changes);
    if (now === said.current) return;
    said.current = now;
    onChange(changes);
  });
}

/** The frames of an answer's surfaces, by part. What is still missing at the end is reported. */
export function useAnswerFrames(message: Message | undefined, getFrame: Answer["getFrame"], { mode, onDiagnostic, onChange }: { readonly mode: ParergonMode } & { readonly [K in "onDiagnostic" | "onChange"]: ParergonMessageProps[K] | undefined }, host: Host): { readonly frames: ReadonlyMap<string, Frame>; readonly gaps: ReadonlySet<number>; readonly streaming: boolean } {
  const streaming = message?.status === "streaming";
  const frames = new Map<string, Frame>();
  if (mode !== "markdown") for (const part of message?.parts ?? []) if (part.type === "surface") frames.set(part.id, getFrame(part.surface));
  // While a message streams a missing value may still arrive, so it is reported only if it never does.
  useDiagnostics([...frames.values()].flatMap((f) => f.diagnostics).filter((d) => !streaming || d.code !== "value.missing"), onDiagnostic, host);
  useChanges(frames, onChange);
  // Said only once the answer has ended: until then a corrected surface may still take its place.
  return { frames, streaming, gaps: new Set(streaming || mode === "markdown" ? [] : message?.refused?.map((r) => Math.min(r.at, message.parts.length))) };
}
