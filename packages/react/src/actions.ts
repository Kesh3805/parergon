import { checkSchema, diag, isActionRef, structuralEqual, type FrameNode } from "@parergon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParergon } from "./provider.js";
import type { ActionState } from "./types.js";

/** One press of a control: what it will do, fixed at that moment. */
interface Attempt {
  readonly action: string;
  readonly payload: { readonly [key: string]: unknown } | undefined;
  readonly confirmText?: string;
  readonly sends?: Attempt["payload"];
}
type AttemptState = ActionState & { readonly attempt: Attempt };

const IDLE: ActionState = { status: "idle" };
export const UNAVAILABLE: ActionState = { status: "error", error: "This action is not available." };
const errorText = (e: unknown, otherwise: string) => (e instanceof Error && e.message ? e.message : otherwise);

/** Distinguishes attempts across remounts, reloads and tabs, so a host can use actionId for idempotency. */
let attempts = 0;
const newAttemptId = (): string => `${[...crypto.getRandomValues(new Uint32Array(2))].map((n) => n.toString(36)).join("")}-${++attempts}`;

/**
 * Host action controller (P08): pending/result/error states, optional host-supplied confirmation,
 * payload schema validation at dispatch, and an in-flight guard against double submission.
 * An attempt is captured when the control is pressed; confirming sends that, never what data or a
 * patch has since put in its place.
 */
export function useNodeActions(node: FrameNode | undefined, messageId: string) {
  const { actions, onDiagnostic } = useParergon();
  const [states, setStates] = useState<{ readonly [prop: string]: AttemptState }>({});
  const inFlight = useRef(new Set<string>());

  const isCurrent = useCallback(
    (prop: string, s: AttemptState): boolean => {
      const ref = node?.props[prop];
      return s.status === "pending" || (isActionRef(ref) && ref.action === s.attempt.action && structuralEqual(ref.payload, s.attempt.payload));
    },
    [node],
  );
  // A question or outcome about an earlier payload no longer applies once the payload changes.
  useEffect(() => {
    setStates((all) => {
      const kept = Object.entries(all).filter(([prop, s]) => isCurrent(prop, s));
      return kept.length === Object.keys(all).length ? all : Object.fromEntries(kept);
    });
  }, [isCurrent]);

  return useCallback(
    (prop: string) => {
      const ref = node?.props[prop];
      const available = isActionRef(ref) && actions[ref.action] !== undefined;
      const stored = states[prop];
      const state = stored && isCurrent(prop, stored) ? stored : undefined;
      const set = (attempt: Attempt, next: ActionState) => setStates((all) => ({ ...all, [prop]: { ...next, attempt } }));
      const context = { messageId, ...(node ? { nodeId: node.id } : {}) };

      const refuse = (attempt: Attempt) => {
        onDiagnostic?.(diag("action.rejected", "error", `Action "${attempt.action}" payload rejected`, context));
        set(attempt, { status: "error", error: "This action could not be sent." });
      };
      const dispatch = (attempt: Attempt) => {
        const host = actions[attempt.action];
        if (!host || !node || inFlight.current.has(prop)) return;
        if (host.schema && !checkSchema(host.schema, attempt.payload).ok) return refuse(attempt);
        inFlight.current.add(prop);
        const actionId = `${node.stateKey}#${newAttemptId()}`;
        set(attempt, { status: "pending" });
        Promise.resolve()
          .then(() => host.handler(attempt.payload, { actionId, messageId }))
          .then(
            (result) => set(attempt, { status: "success", result }),
            (error: unknown) => {
              onDiagnostic?.(diag("action.failed", "error", `Action "${attempt.action}" failed`, context));
              set(attempt, { status: "error", error: errorText(error, "Action failed") });
            },
          )
          .finally(() => inFlight.current.delete(prop));
      };

      const run = () => {
        if (!available || !isActionRef(ref) || state?.status === "pending" || state?.status === "confirming") return;
        const attempt: Attempt = { action: ref.action, payload: ref.payload };
        // Data it points at that is not there would reach the app as nothing at all. What a reader left empty may.
        if (node!.bindings.some((b) => b.propPointer.startsWith(`/${prop}/`) && !/^state:/.test(b.dataPointer) && b.state !== "present" && b.state !== "null")) return refuse(attempt);
        const ask = actions[ref.action]!.confirm;
        if (ask === undefined) {
          dispatch(attempt);
          return;
        }
        try {
          // Words fixed in advance cannot vouch for what the answer put in the payload, so it is shown with them.
          set({ ...attempt, ...(typeof ask === "string" ? { confirmText: ask, sends: attempt.payload } : { confirmText: ask(attempt.payload) }) }, { status: "confirming" });
        } catch (error) {
          set(attempt, { status: "error", error: errorText(error, "This action is not possible.") });
        }
      };

      return {
        state: available ? (state ?? IDLE) : UNAVAILABLE,
        run,
        confirm: () => {
          if (state?.status === "confirming") dispatch(state.attempt);
        },
        cancel: () => {
          if (state?.status === "confirming") set(state.attempt, IDLE);
        },
        ...(state?.attempt.confirmText !== undefined ? { confirmText: state.attempt.confirmText, sends: state.attempt.sends } : {}),
      };
    },
    [states, node, actions, messageId, onDiagnostic, isCurrent],
  );
}
