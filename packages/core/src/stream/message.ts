/**
 * Non-streaming inputs (PRD §5): a plain string or a NormalizedMessage snapshot.
 */
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { checkJsonValue, isPlainObject, isSurfaceShape, isValidId } from "../protocol/guards.js";
import type { DataAnnotations, JsonValue, Message, MessageStatus, Part, RefusedPart } from "../protocol/types.js";
import { validateSurface, withoutNodes, type ValidationContext } from "../validate/surface.js";

export interface NormalizedMessageInput {
  readonly id: string;
  readonly parts: readonly Part[];
  readonly status?: MessageStatus;
  readonly data?: JsonValue;
  readonly annotations?: DataAnnotations;
  readonly error?: string;
}

export function emptyMessage(id: string): Message {
  return { id, parts: [], status: "streaming", stream: "live", data: undefined, dataRevision: 0, annotations: {} };
}

export function messageFromText(id: string, text: string, status: MessageStatus = "complete"): NormalizedMessageInput {
  return { id, status, parts: text.length > 0 ? [{ type: "text", id: "text-0", text }] : [] };
}

export type NormalizeResult =
  | { readonly ok: true; readonly message: Message; readonly diagnostics: readonly Diagnostic[] }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

/** Validates a snapshot. Surfaces are fully validated; complete messages have orphans removed. */
export function normalizeMessage(input: unknown, ctx: Omit<ValidationContext, "allowStaged" | "messageId">): NormalizeResult {
  const diagnostics: Diagnostic[] = [];
  const bad = (message: string, extra?: { messageId?: string }): NormalizeResult => {
    diagnostics.push(diag("host.invalid", "error", message, extra));
    return { ok: false, diagnostics };
  };
  if (!isPlainObject(input)) return bad("Message must be an object");
  const id = input["id"];
  if (!isValidId(id, ctx.limits)) return bad("Invalid message id");
  const status = (input["status"] ?? "complete") as MessageStatus;
  if (status !== "streaming" && status !== "complete" && status !== "error") return bad("Invalid status", { messageId: id });
  const rawParts = input["parts"];
  if (!Array.isArray(rawParts)) return bad("parts must be an array", { messageId: id });
  const unusable = input["data"] === undefined ? undefined : checkJsonValue(input["data"], ctx.limits);
  if (unusable) return bad(`data is not JSON or too large: ${unusable}`, { messageId: id });
  const annotations = input["annotations"];
  if (annotations !== undefined && (!isPlainObject(annotations) || !Object.values(annotations).every((v) => v === "loading" || v === "suppressed"))) {
    return bad("Invalid annotations", { messageId: id });
  }

  const vctx: ValidationContext = { ...ctx, allowStaged: status === "streaming", messageId: id };
  const parts: Part[] = [];
  const refused: RefusedPart[] = [];
  const seen = new Set<string>();
  let textLength = 0;
  let surfaces = 0;
  for (const part of rawParts as unknown[]) {
    if (!isPlainObject(part) || !isValidId(part["id"], ctx.limits) || seen.has(part["id"])) return bad("Invalid or duplicate part id", { messageId: id });
    seen.add(part["id"]);
    switch (part["type"]) {
      case "text":
        if (typeof part["text"] !== "string") return bad("Text part must have text", { messageId: id });
        textLength += part["text"].length;
        if (textLength > ctx.limits.maxTextLength) return bad("Text exceeds maxTextLength", { messageId: id });
        parts.push({ type: "text", id: part["id"], text: part["text"], ...(part["plain"] === true ? { plain: true as const } : {}) });
        break;
      case "surface": {
        const surface = part["surface"];
        if (!isSurfaceShape(surface) || surface.id !== part["id"]) {
          const reason = isSurfaceShape(surface) ? `The surface part "${part["id"]}" holds a surface with id "${surface.id}"; they must be equal` : `The surface part "${part["id"]}" has no valid surface`;
          diagnostics.push(diag("surface.invalid", "error", `${reason}; the rest of the message is kept`, { messageId: id }));
          refused.push({ id: part["id"], at: parts.length });
          break;
        }
        if (++surfaces > ctx.limits.maxSurfacesPerMessage) return bad("Too many surfaces", { messageId: id });
        const result = validateSurface(surface, vctx);
        diagnostics.push(...result.diagnostics);
        if (!result.ok) {
          // Error isolation (PRD P10): an invalid surface is dropped whole (surfaces are atomic),
          // but the message's text and its other surfaces are kept.
          diagnostics.push(diag("surface.invalid", "error", `Surface "${surface.id}" rejected`, { messageId: id, surfaceId: surface.id }));
          refused.push({ id: surface.id, at: parts.length });
          break;
        }
        let committed = surface;
        if (!vctx.allowStaged && result.orphans.length > 0) {
          committed = withoutNodes(surface, result.orphans);
          diagnostics.push(diag("surface.orphan-removed", "warning", `${result.orphans.length} unreachable node(s) removed`, { messageId: id, surfaceId: surface.id }));
        }
        parts.push({ type: "surface", id: surface.id, surface: committed });
        break;
      }
      case "tool": {
        const state = part["state"];
        if (typeof part["toolName"] !== "string" || (state !== "pending" && state !== "complete" && state !== "error")) {
          return bad("Invalid tool part", { messageId: id });
        }
        const tool: { -readonly [K in keyof Part]?: unknown } & Record<string, unknown> = { type: "tool", id: part["id"], toolName: part["toolName"], state };
        if (typeof part["dataPath"] === "string") tool["dataPath"] = part["dataPath"];
        if (typeof part["errorText"] === "string") tool["errorText"] = part["errorText"];
        parts.push(tool as unknown as Part);
        break;
      }
      default:
        return bad("Unknown part type", { messageId: id });
    }
  }

  const message: Message = {
    id,
    parts,
    status,
    stream: status === "streaming" ? "live" : "ended",
    data: input["data"] as JsonValue | undefined,
    dataRevision: input["data"] === undefined ? 0 : 1,
    annotations: (annotations as DataAnnotations | undefined) ?? {},
    ...(typeof input["error"] === "string" ? { error: input["error"] } : {}),
    ...(refused.length > 0 ? { refused } : {}),
  };
  return { ok: true, message, diagnostics };
}
