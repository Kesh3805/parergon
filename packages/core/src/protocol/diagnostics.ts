/**
 * Diagnostics carry codes, ids and pointers: never data values (threat model T7).
 */
export type DiagnosticSeverity = "error" | "warning" | "info";

export type DiagnosticCode =
  // event envelope / shape
  | "event.invalid"
  // sequencing
  | "stream.duplicate"
  | "stream.duplicate-conflict"
  | "stream.stale-event"
  | "stream.buffer-overflow"
  | "stream.resync-required"
  | "stream.after-end"
  // text
  | "text.too-long"
  // surfaces
  | "surface.invalid"
  | "surface.unknown"
  | "surface.stale-revision"
  | "surface.too-many"
  | "surface.root-missing"
  | "surface.dangling-child"
  | "surface.multiple-parents"
  | "surface.cycle"
  | "surface.too-deep"
  | "surface.too-many-nodes"
  | "surface.too-many-children"
  | "surface.orphan-staged"
  | "surface.orphan-removed"
  | "node.invalid"
  | "node.id-mismatch"
  | "component.unknown"
  | "component.child-not-permitted"
  | "props.invalid"
  | "props.too-deep"
  | "props.string-too-long"
  | "props.async-schema"
  | "binding.invalid-pointer"
  | "binding.not-permitted"
  | "binding.required"
  // linked calculations
  | "calc.cycle"
  | "calc.duplicate-key"
  | "url.unsafe"
  | "url.bound-not-permitted"
  | "action.unknown"
  | "action.invalid"
  // data
  | "data.patch-failed"
  | "data.stale-revision"
  | "data.invalid"
  // resolution
  | "value.missing"
  | "value.invalid"
  // host
  | "host.invalid"
  // A2UI adapter: refused input, features not honoured, shown differently, data crossing the trust line
  | "a2ui.invalid"
  | "a2ui.unsupported"
  | "a2ui.adapted"
  | "a2ui.untrusted"
  // AG-UI adapter: refused input, events and features not honoured, data the host did not trust
  | "agui.invalid"
  | "agui.unsupported"
  | "agui.untrusted"
  // rendering (renderers)
  | "render.error"
  | "action.failed"
  | "action.rejected";

export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly severity: DiagnosticSeverity;
  readonly message: string;
  readonly messageId?: string;
  readonly streamId?: string;
  readonly seq?: number;
  readonly surfaceId?: string;
  readonly nodeId?: string;
  readonly pointer?: string;
  readonly prop?: string;
}

export type DiagnosticContext = Omit<Diagnostic, "code" | "severity" | "message">;

export function diag(
  code: DiagnosticCode,
  severity: DiagnosticSeverity,
  message: string,
  context?: DiagnosticContext,
): Diagnostic {
  return context ? { code, severity, message, ...context } : { code, severity, message };
}

export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === "error");
}
