import type { Diagnostic, EngineStore, Frame, Message, Surface, DataDescriptor } from "@parergon/core";
import { Fragment, memo, useCallback, useMemo, type ReactNode } from "react";
import { useAnswerFrames, useSnapshot, useStored, type Answer, type ParergonMessageProps, type ParergonMode } from "./answer-state.js";
import { ArrivalContext, useArrivalPass, useArrivals } from "./arrival.js";
import { NodeBoundary, renderError } from "./node.js";
import { useParergon } from "./provider.js";
import { DescriptorsContext } from "./sources.js";
import { StreamingContext } from "./streaming.js";
import { PlainText } from "./plain-text.js";
import { SurfaceView } from "./surface.js";
import { piecesOf, WithinContext } from "./within.js";
import { toolWords } from "./catalog/format.js";

export type { ParergonMessageProps, ParergonMode };

/** Hosts often redraw their whole list for each token, so a message given the same props as before is skipped. */
const Same = memo((props: ParergonMessageProps) => (props.store ? <StoreMessage {...props} /> : <SnapshotMessage {...props} />));

/** Renders one assistant message. Drop-in replacement for a Markdown renderer. */
export function ParergonMessage(props: ParergonMessageProps) {
  // A plain function, as a memo is not a component to the types of React 18.
  return <Same {...props} />;
}

const SnapshotMessage = (props: ParergonMessageProps) => <Drawn {...props} answer={useSnapshot(props, useParergon())} />;
const StoreMessage = (props: Extract<ParergonMessageProps, { readonly store: EngineStore }>) => <Drawn {...props} answer={useStored(props, useParergon())} />;

function Drawn({ answer: { message, text, getFrame, setState }, mode = "auto", onDiagnostic, onChange, className, descriptors, store }: ParergonMessageProps & { readonly answer: Answer }) {
  const arrival = useArrivals(useParergon().motion !== "none");
  if (!message) return <MessageShell className={className} streaming={!!store}>{text ? <div className="prg-plain">{text}</div> : null}</MessageShell>;
  return <MessageBody message={message} mode={mode} getFrame={getFrame} setState={setState} onDiagnostic={onDiagnostic} onChange={onChange} className={className} descriptors={descriptors} arrival={arrival} />;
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
  readonly onChange: ParergonMessageProps["onChange"] | undefined;
  readonly className: string | undefined;
  readonly descriptors: readonly DataDescriptor[] | undefined;
  readonly arrival: ReturnType<typeof useArrivals>;
}

function MessageBody({ message, mode, getFrame, setState, onDiagnostic, onChange, className, descriptors, arrival }: BodyProps) {
  const { frames, gaps, streaming } = useAnswerFrames(message, getFrame, { mode, onDiagnostic, onChange }, useParergon());
  useArrivalPass(arrival, streaming);
  const within = useMemo(() => piecesOf(message.parts), [message.parts]);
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
              {part.type === "text" && part.plain ? <PlainText text={part.text} streaming={streaming && index === lastText} /> : part.type === "text" ? <TextBlock text={part.text} streaming={streaming && index === lastText} within={within} /> : null}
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

const TextBlock = memo(function TextBlock({ text, streaming, within }: { readonly text: string; readonly streaming: boolean; readonly within: readonly string[] | undefined }) {
  const { Markdown, onDiagnostic } = useParergon();
  // Text that cannot be drawn, or whose module did not load, is still read, and takes nothing else down with it.
  // Tried again when the text has ended, and not with every word that arrives.
  return (
    <NodeBoundary resetKeys={[streaming || text, Markdown]} fallback={<PlainText text={text} streaming={streaming} />} onError={(error) => onDiagnostic?.(renderError("Markdown", error))}>
      <WithinContext.Provider value={within}>
        <Markdown text={text} streaming={streaming} />
      </WithinContext.Provider>
    </NodeBoundary>
  );
});

function ToolStatus({ name, state, error }: { readonly name: string; readonly state: "pending" | "complete" | "error"; readonly error: string | undefined }) {
  if (state === "complete") return null;
  return (
    <div className="prg-tool" data-state={state} role="status">
      {toolWords(name, state === "error", error)}
    </div>
  );
}
