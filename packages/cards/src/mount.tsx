/** Draws one card in an element. The card is the React package's own; what draws it here is Preact, bundled in. */
import type { FrameNode, Policy } from "@parergon/core";
import { createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "preact-render-to-string";
import { UNAVAILABLE } from "@react/actions.js";
import { ArrivalContext } from "@react/arrival.js";
import { StreamingContext } from "@react/streaming.js";
import type { ComponentRenderProps } from "@react/types.js";
import { Guard } from "./guard.js";
import { PolicyContext } from "./shim/provider.js";

export interface CardView {
  readonly node: FrameNode;
  readonly state: ComponentRenderProps["state"];
  readonly action: ComponentRenderProps["action"];
  readonly idPrefix: string;
  readonly policy: Policy;
  readonly streaming: boolean;
  /** May move: motion is on, and the message has been drawn once. */
  readonly live: boolean;
}

const tree = (component: unknown, { node, state, action, idPrefix, policy, streaming }: CardView, arrival: { live: boolean; streaming: boolean; marked: HTMLElement[] }) => (
  <PolicyContext.Provider value={policy}>
    <StreamingContext.Provider value={streaming}>
      <ArrivalContext.Provider value={arrival}>{createElement(component as ComponentType<ComponentRenderProps>, { node, props: node.props, children: [], state, action, idPrefix })}</ArrivalContext.Provider>
    </StreamingContext.Provider>
  </PolicyContext.Provider>
);

/** An element that a card draws as its own root, for one that the page's styles look for right inside a node. Preact asks a parent only for these. */
const itself = (host: Element) => ({ nodeType: 1, namespaceURI: host.namespaceURI, firstChild: host, childNodes: [host], contains: (n: Node) => host.contains(n), insertBefore: (n: Node) => n, removeChild: (n: Node) => n }) as unknown as Element;

/** `failed` is told when a card throws, as it is drawn or later, so that its words can take its place. With `whole`, the host is the card's own outer element, of the same kind. */
export function mount(component: unknown, host: Element, failed: (error: unknown) => void, whole = false): { draw(view: CardView): void; remove(): void } {
  const root = createRoot(whole ? itself(host) : host);
  const arrival = { live: false, streaming: false, marked: [] as HTMLElement[] };
  return {
    draw(view) {
      arrival.live = view.live;
      root.render(<Guard failed={failed}>{tree(component, view, arrival)}</Guard>);
    },
    remove: () => root.unmount(),
  };
}

/** The same card as text, for a server. */
export const html = (component: unknown, view: CardView): string => renderToString(tree(component, view, { live: false, streaming: false, marked: [] }) as never);

/** The state of an action the app does not offer. Cards know it by identity. */
export { UNAVAILABLE };
