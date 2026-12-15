import {
  compose,
  computeFrame,
  DEFAULT_LIMITS,
  messageFromText,
  normalizeMessage,
  type DataAnnotations,
  type DataDescriptor,
  type Diagnostic,
  type EngineStore,
  type Frame,
  type JsonValue,
  type Message,
  type NormalizedMessageInput,
  type Part,
  type Surface,
} from "@parergon/core";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useParergon } from "./provider.js";
import { SurfaceView } from "./surface.js";

export type ParergonMode = "markdown" | "auto" | "planned";

export interface ParergonMessageProps {
  /** A plain string, a NormalizedMessage snapshot, or omitted when rendering from `store`. */
  readonly message?: string | NormalizedMessageInput;
  /** Streaming path: a store fed by the host's transport, plus the message to show. */
  readonly store?: EngineStore;
  readonly messageId?: string;
  /** Id used for string input. Default "message". */
  readonly id?: string;
  /** For string input: whether more text is still arriving. */
  readonly streaming?: boolean;
  /** Trusted host data (tool results). Overrides message data. */
  readonly data?: JsonValue;
  readonly annotations?: DataAnnotations;
  /** Automatic mode: descriptors of the host data to present (PRD §8). */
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
    .map((p) => (p && typeof p === "object" && (p as { type?: unknown }).type === "text" && typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : ""))
    .filter(Boolean)
    .join("\n\n");
}

function withAutoSurface(message: Message, mode: ParergonMode, descriptors: readonly DataDescriptor[] | undefined): { message: Message; diagnostics: readonly Diagnostic[] } {
  if (mode !== "auto" || !descriptors || descriptors.length === 0) return { message, diagnostics: [] };
  if (message.parts.some((p) => p.type === "surface")) return { message, diagnostics: [] };
  const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n");
  const result = compose({ messageId: message.id, data: message.data, descriptors, text, surfaceId: COMPOSED_SURFACE_ID });
  if (!result.surface) return { message, diagnostics: result.diagnostics };
  const part: Part = { type: "surface", id: result.surface.id, surface: result.surface };
  return { message: { ...message, parts: [...message.parts, part] }, diagnostics: result.diagnostics };
}

/** Renders one assistant message. Drop-in replacement for a Markdown renderer. */
export function ParergonMessage(props: ParergonMessageProps) {
  return props.store ? <StoreMessage {...props} store={props.store} /> : <SnapshotMessage {...props} />;
}

function useDiagnostics(diagnostics: readonly Diagnostic[], local?: (d: Diagnostic) => void) {
  const { onDiagnostic } = useParergon();
  // Latest callbacks via a ref: inline handlers (which may set state) must not re-emit diagnostics.
  const callbacks = useRef({ local, onDiagnostic });
  useEffect(() => {
    callbacks.current = { local, onDiagnostic };
  });
  // Emit only when the diagnostics' content changes. Hosts often rebuild message objects on
  // every render; keying by identity would re-emit (and loop, if the handler sets state).
  const key = diagnostics.length === 0 ? "" : JSON.stringify(diagnostics);
  useEffect(() => {
    if (key === "") return;
    for (const d of JSON.parse(key) as Diagnostic[]) {
      callbacks.current.local?.(d);
      callbacks.current.onDiagnostic?.(d);
    }
  }, [key]);
}

/** Non-streaming input: normalization and frames are pure functions of props (SSR/hydration safe). */
function SnapshotMessage({ message: input, id = "message", streaming = false, data, annotations, descriptors, mode = "auto", onDiagnostic, className }: ParergonMessageProps) {
  const { registry, policy } = useParergon();
  const resolved = useMemo<Resolved>(() => {
    const raw: unknown = typeof input === "string" ? messageFromText(id, input, streaming ? "streaming" : "complete") : input;
    const withHost =
      raw && typeof raw === "object" && (data !== undefined || annotations !== undefined)
        ? { ...(raw as object), ...(data !== undefined ? { data } : {}), ...(annotations !== undefined ? { annotations } : {}) }
        : raw;
    const result = normalizeMessage(withHost, { limits: DEFAULT_LIMITS, registry, policy });
    if (!result.ok) return { message: undefined, diagnostics: result.diagnostics, fallbackText: textOf(input) };
    const auto = withAutoSurface(result.message, mode, descriptors);
    return { message: auto.message, diagnostics: [...result.diagnostics, ...auto.diagnostics], fallbackText: "" };
  }, [input, id, streaming, data, annotations, descriptors, mode, registry, policy]);

  // Local interaction state, reset when the message identity changes (P07).
  const messageKey = resolved.message?.id;
  const [local, setLocal] = useState<{ owner: string | undefined; surfaces: { [surfaceId: string]: { values: { [k: string]: unknown }; version: number } } }>({ owner: messageKey, surfaces: {} });
  const surfacesState = local.owner === messageKey ? local.surfaces : {};
  const previous = useRef(new Map<string, { frame: Frame; surface: Surface; message: Message }>());
  const getFrame = (surface: Surface): Frame => {
    const message = resolved.message!;
    const ls = surfacesState[surface.id];
    const version = ls?.version ?? 0;
    const cached = previous.current.get(surface.id);
    if (cached && cached.surface === surface && cached.message === message && cached.frame.stateVersion === version) return cached.frame;
    const prior = cached && cached.message.id === message.id ? cached.frame : undefined;
    const frame = computeFrame(message, surface, registry, prior, ls?.values ?? {}, version);
    previous.current.set(surface.id, { frame, surface, message });
    return frame;
  };
  const setState = useCallback(
    (surfaceId: string, key: string, value: unknown) =>
      setLocal((prev) => {
        const surfaces = prev.owner === messageKey ? prev.surfaces : {};
        const current = surfaces[surfaceId];
        return { owner: messageKey, surfaces: { ...surfaces, [surfaceId]: { values: { ...(current?.values ?? {}), [key]: value }, version: (current?.version ?? 0) + 1 } } };
      }),
    [messageKey],
  );

  useDiagnostics(resolved.diagnostics, onDiagnostic);
  if (!resolved.message) return <MessageShell className={className} streaming={false} fallback={resolved.fallbackText} />;
  return <MessageBody message={resolved.message} mode={mode} getFrame={getFrame} setState={setState} className={className} />;
}

/** Streaming input: subscribes to a host-fed store (events, revisions, resync). */
function StoreMessage({ store, messageId, data, annotations, descriptors, mode = "auto", onDiagnostic, className }: ParergonMessageProps & { readonly store: EngineStore }) {
  const id = messageId ?? "";
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const version = useSyncExternalStore(subscribe, store.getVersion, store.getVersion);
  const message = store.getMessage(id);

  useEffect(() => {
    if (message && (data !== undefined || annotations !== undefined)) store.setData(id, data ?? message.data, annotations);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, id, data, annotations, message === undefined]);

  const auto = useMemo(() => (message ? withAutoSurface(message, mode, descriptors) : undefined), [message, mode, descriptors]);
  useDiagnostics(auto?.diagnostics ?? [], onDiagnostic);
  const { registry } = useParergon();
  const autoFrames = useRef(new Map<string, Frame>());
  if (!message || !auto) return <MessageShell className={className} streaming={true} fallback="" />;

  const getFrame = (surface: Surface): Frame => {
    const fromStore = store.getFrame(id, surface.id);
    if (fromStore) return fromStore;
    // Composed (auto) surfaces are not in the store: resolve them here with store-held local state.
    const ls = store.getLocalState(id, surface.id);
    const cached = autoFrames.current.get(surface.id);
    if (cached && cached.stateVersion === version && cached.dataRevision === auto.message.dataRevision && cached.revision === surface.revision) return cached;
    const frame = computeFrame(auto.message, surface, registry, cached, ls, version);
    autoFrames.current.set(surface.id, frame);
    return frame;
  };
  const setState = (surfaceId: string, key: string, value: unknown) => store.setLocalState(id, surfaceId, key, value as JsonValue);
  return <MessageBody message={auto.message} mode={mode} getFrame={getFrame} setState={setState} className={className} />;
}

function MessageShell({ className, streaming, fallback }: { readonly className: string | undefined; readonly streaming: boolean; readonly fallback: string }) {
  const { theme, brandStyle, brandName } = useParergon();
  return (
    <div className={["prg-message", className].filter(Boolean).join(" ")} data-parergon-theme={theme} data-parergon-brand={brandName} style={brandStyle} aria-busy={streaming || undefined}>
      {fallback ? <div className="prg-plain">{fallback}</div> : null}
    </div>
  );
}

interface BodyProps {
  readonly message: Message;
  readonly mode: ParergonMode;
  readonly getFrame: (surface: Surface) => Frame;
  readonly setState: (surfaceId: string, key: string, value: unknown) => void;
  readonly className: string | undefined;
}

function MessageBody({ message, mode, getFrame, setState, className }: BodyProps) {
  const { theme, brandStyle, brandName } = useParergon();
  const streaming = message.status === "streaming";
  const lastText = message.parts.reduce((last, p, i) => (p.type === "text" ? i : last), -1);
  return (
    <div className={["prg-message", className].filter(Boolean).join(" ")} data-parergon-theme={theme} data-parergon-brand={brandName} style={brandStyle} data-status={message.status} aria-busy={streaming || undefined}>
      {message.parts.map((part, index) => {
        if (part.type === "text") return <TextBlock key={part.id} text={part.text} streaming={streaming && index === lastText} />;
        if (part.type === "tool") return <ToolStatus key={part.id} name={part.toolName} state={part.state} error={part.errorText} />;
        if (mode === "markdown") return null;
        return <SurfaceView key={part.id} frame={getFrame(part.surface)} setState={(key, value) => setState(part.id, key, value)} />;
      })}
      {message.status === "error" && message.error ? (
        <div className="prg-callout" data-tone="danger" role="alert">
          {message.error}
        </div>
      ) : null}
      {message.stream === "resync-required" ? (
        <div className="prg-callout" data-tone="warning" role="status">
          Reconnecting…
        </div>
      ) : null}
    </div>
  );
}

const TextBlock = memo(function TextBlock({ text, streaming }: { readonly text: string; readonly streaming: boolean }) {
  const { Markdown } = useParergon();
  return <Markdown text={text} streaming={streaming} />;
});

function ToolStatus({ name, state, error }: { readonly name: string; readonly state: "pending" | "complete" | "error"; readonly error: string | undefined }) {
  if (state === "complete") return null;
  return (
    <div className="prg-tool" data-state={state} role="status">
      {state === "pending" ? `Running ${name}…` : `${name} failed${error ? `: ${error}` : ""}`}
    </div>
  );
}
