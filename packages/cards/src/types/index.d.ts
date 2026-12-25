import type { FrameNode, Policy } from "@parergon/core";

/** What one card is drawn from. */
export interface CardView {
  readonly node: FrameNode;
  readonly state: { readonly get: (key: string) => unknown; readonly set: (key: string, value: unknown) => void };
  readonly action: (prop: string) => {
    readonly state: { readonly status: "idle" | "confirming" | "pending" | "success" | "error"; readonly result?: unknown; readonly error?: string };
    readonly run: () => void;
    readonly cancel: () => void;
    readonly confirm: () => void;
    readonly confirmText?: string;
    readonly sends?: { readonly [key: string]: unknown } | undefined;
  };
  readonly idPrefix: string;
  readonly policy: Policy;
  readonly streaming: boolean;
  /** May move: motion is on, and the message has been drawn once. */
  readonly live: boolean;
}
/** How a card is drawn. Only `mount` and `html` can use it. */
export type Drawing = { readonly __drawing: never };
/** Draws a card in an element. `failed` is told when it throws, as it is drawn or later. */
export declare function mount(component: Drawing, host: Element, failed: (error: unknown) => void, whole?: boolean): { draw(view: CardView): void; remove(): void };
/** The same card as text, for a server. */
export declare function html(component: Drawing, view: CardView): string;
/** The state of an action the app does not offer. */
export declare const UNAVAILABLE: { readonly status: "error"; readonly error: string };
