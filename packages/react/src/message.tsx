import {
  compose,
  computeFrame,
  isFrameCurrent,
  validateSurface,
  DEFAULT_LIMITS,
  messageFromText,
  normalizeMessage,
  type DataAnnotations,
  type DataDescriptor,
  type Diagnostic,
  type EngineStore,
  type Frame,
  type FrameContext,
  type JsonValue,
  type Message,
  type NormalizedMessageInput,
  type Part,
  type Surface,
} from "@parergon/core";
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrivalContext, useArrivalPass, useArrivals } from "./arrival.js";
import { useParergon } from "./provider.js";
import { DescriptorsContext } from "./sources.js";
import { StreamingContext } from "./streaming.js";
import { PlainText } from "./plain-text.js";
import { NodeBoundary, renderError, SurfaceView } from "./surface.js";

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
    const part: Part = { type: "surface", id: composed.surface.id, surface: composed.surface };
    // An answer made of figures opens with them: below the text, every new line would push them down.
    const leads = descriptors!.some((d) => d.role !== "evidence");
    // What was refused stood between the parts, which have all moved down one.
    const refused = (message.refused ?? []).map((r) => ({ ...r, at: r.at + +leads }));
    return { message: { ...message, refused, parts: leads ? [part, ...message.parts] : [...message.parts, part] }, diagnostics: composed.diagnostics };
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

/** Hosts often redraw their whole list for each token, so a message given the same props as before is skipped. */
const Same = memo((props: ParergonMessageProps) => (props.store ? <StoreMessage {...props} /> : <SnapshotMessage {...props} />));

/** Renders one assistant message. Drop-in replacement for a Markdown renderer. */
export function ParergonMessage(props: ParergonMessageProps) {
  // A plain function, as a memo is not a component to the types of React 18.
  return <Same {...props} />;
}

function useDiagnostics(diagnostics: readonly Diagnostic[], local?: (d: Diagnostic) => void) {
  const { onDiagnostic } = useParergon();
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
function SnapshotMessage({ message: input, id = "message", streaming = false, data, annotations, descriptors, mode = "auto", onDiagnostic, className }: ParergonMessageProps) {
  const { registry, policy, motion } = useParergon();
  const arrival = useArrivals(motion !== "none");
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

  useDiagnostics([...resolved.diagnostics, ...auto.diagnostics], onDiagnostic);
  if (!auto.message) return <MessageShell className={className} streaming={false}>{resolved.fallbackText ? <div className="prg-plain">{resolved.fallbackText}</div> : null}</MessageShell>;
  return <MessageBody message={auto.message} mode={mode} getFrame={getFrame} setState={setState} onDiagnostic={onDiagnostic} className={className} descriptors={descriptors} arrival={arrival} />;
}

/**
 * A store made without this provider's registry has not checked its surfaces against the catalog
 * that will render them (no registry at all means no component, binding or action checks). They are
 * checked here instead, so a forgotten option cannot switch validation off.
 */
function useCheckedSurfaces(message: Message | undefined, store: EngineStore): { readonly message: Message | undefined; readonly diagnostics: readonly Diagnostic[] } {
  const { registry, policy } = useParergon();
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
function StoreMessage({ store, messageId: id, data, annotations, descriptors, mode = "auto", onDiagnostic, className }: Extract<ParergonMessageProps, { readonly store: EngineStore }>) {
  const { registry, policy, motion } = useParergon();
  const arrival = useArrivals(motion !== "none");
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  // This message's own version: a token for another one is no work here.
  const version = () => store.getVersion(id);
  useSyncExternalStore(subscribe, version, version);
  const stored = store.getMessage(id);
  // Host data is laid over the message, not written into the store: whatever the stream sends later,
  // or a resync replaces, the host's values are what is shown.
  const overridden = data !== undefined || annotations !== undefined;
  const message = useMemo(() => (stored && overridden ? { ...stored, data: data === undefined ? stored.data : (data as JsonValue), annotations: annotations ?? stored.annotations } : stored), [stored, overridden, data, annotations]);
  const checked = useCheckedSurfaces(message, store);
  const auto = useAutoSurface(checked.message, mode, descriptors);
  const resolve = useFrames(auto.message, { registry, policy, limits: store.config.limits }, (surfaceId) => ({ state: store.getLocalState(id, surfaceId) }));
  const setState = useCallback((surfaceId: string, key: string, value: unknown) => void store.setLocalState(id, surfaceId, key, value as JsonValue), [store, id]);
  useDiagnostics([...store.getDiagnostics(id), ...checked.diagnostics, ...auto.diagnostics], onDiagnostic);
  if (!auto.message) return <MessageShell className={className} streaming />;
  const getFrame = (surface: Surface): Frame => (!overridden && store.config.registry === registry && store.getFrame(id, surface.id)) || resolve(surface);
  return <MessageBody message={auto.message} mode={mode} getFrame={getFrame} setState={setState} onDiagnostic={onDiagnostic} className={className} descriptors={descriptors} arrival={arrival} />;
}

/** What every answer stands in, with or without anything to show yet. */
function MessageShell({ className, status, streaming, children }: { readonly className: string | undefined; readonly status?: Message["status"]; readonly streaming: boolean; readonly children?: ReactNode }) {
  const { theme, brandStyle, brandName, motion } = useParergon();
  return (
    <div className={className ? `prg-message ${className}` : "prg-message"} data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle} data-status={status} aria-busy={streaming || undefined}>
      {children}
    </div>
  );
}

interface BodyProps {
  readonly message: Message;
  readonly mode: ParergonMode;
  readonly getFrame: (surface: Surface) => Frame;
  readonly setState: (surfaceId: string, key: string, value: unknown) => void;
  readonly onDiagnostic: ((d: Diagnostic) => void) | undefined;
  readonly className: string | undefined;
  readonly descriptors: readonly DataDescriptor[] | undefined;
  readonly arrival: ReturnType<typeof useArrivals>;
}

function MessageBody({ message, mode, getFrame, setState, onDiagnostic, className, descriptors, arrival }: BodyProps) {
  const streaming = message.status === "streaming";
  useArrivalPass(arrival, streaming);
  const frames = new Map<string, Frame>();
  if (mode !== "markdown") for (const part of message.parts) if (part.type === "surface") frames.set(part.id, getFrame(part.surface));
  // While a message streams a missing value may still arrive, so it is reported only if it never does.
  useDiagnostics([...frames.values()].flatMap((f) => f.diagnostics).filter((d) => !streaming || d.code !== "value.missing"), onDiagnostic);
  // Said only once the answer has ended: until then a corrected surface may still take its place.
  const gaps = new Set(streaming || mode === "markdown" ? [] : message.refused?.map((r) => Math.min(r.at, message.parts.length)));
  const lastText = message.parts.reduce((last, p, i) => (p.type === "text" ? i : last), -1);
  return (
    <MessageShell className={className} status={message.status} streaming={streaming}>
      <StreamingContext.Provider value={streaming}>
      <ArrivalContext.Provider value={arrival}>
      <DescriptorsContext.Provider value={descriptors}>
        {message.parts.map((part, index) => {
          const frame = frames.get(part.id);
          return (
            <Fragment key={part.id}>
              {gaps.has(index) ? <Omitted /> : null}
              {part.type === "text" ? <TextBlock text={part.text} streaming={streaming && index === lastText} /> : null}
              {part.type === "tool" ? <ToolStatus name={part.toolName} state={part.state} error={part.errorText} /> : null}
              {frame ? <SurfacePartView surfaceId={part.id} frame={frame} setState={setState} /> : null}
            </Fragment>
          );
        })}
        {gaps.has(message.parts.length) ? <Omitted /> : null}
      </DescriptorsContext.Provider>
      </ArrivalContext.Provider>
      </StreamingContext.Provider>
      {message.status === "error" ? (
        <div className="prg-callout" data-tone="danger" role="alert">
          {message.error || "This answer stopped early."}
        </div>
      ) : null}
      {message.stream === "resync-required" ? (
        <div className="prg-callout" data-tone="warning" role="status">
          Reconnecting…
        </div>
      ) : null}
    </MessageShell>
  );
}

/** Stands where a refused surface would have been, so the prose never points at nothing. */
function Omitted() {
  return <p className="prg-omitted">Part of this answer could not be shown.</p>;
}

/** Binds the surface id once, so an unchanged surface keeps the same setter and can be skipped. */
function SurfacePartView({ surfaceId, frame, setState }: { readonly surfaceId: string; readonly frame: Frame; readonly setState: BodyProps["setState"] }) {
  const set = useCallback((key: string, value: unknown) => setState(surfaceId, key, value), [setState, surfaceId]);
  return <SurfaceView frame={frame} setState={set} />;
}

const TextBlock = memo(function TextBlock({ text, streaming }: { readonly text: string; readonly streaming: boolean }) {
  const { Markdown, onDiagnostic } = useParergon();
  // Text that cannot be drawn, or whose module did not load, is still read, and takes nothing else down with it.
  // Tried again when the text has ended, and not with every word that arrives.
  return (
    <NodeBoundary resetKeys={[streaming || text, Markdown]} fallback={<PlainText text={text} streaming={streaming} />} onError={(error) => onDiagnostic?.(renderError("Markdown", error))}>
      <Markdown text={text} streaming={streaming} />
    </NodeBoundary>
  );
});

function ToolStatus({ name, state, error }: { readonly name: string; readonly state: "pending" | "complete" | "error"; readonly error: string | undefined }) {
  if (state === "complete") return null;
  return (
    <div className="prg-tool" data-state={state} role="status">
      {state === "pending" ? `Running ${name}…` : `${name} failed${error ? `: ${error}` : ""}`}
    </div>
  );
}
