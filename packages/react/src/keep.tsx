"use client";
/** Holds what a reader is using in place while the page round it changes. */
import { Component, type ReactNode } from "react";

/** Only when nothing else has it: a field that takes focus as it appears keeps it. */
const giveBack = (had: Element | null): void => {
  const now = document.activeElement;
  if (had instanceof HTMLElement && had !== document.body && had.isConnected && (!now || now === document.body)) had.focus({ preventScroll: true });
};

/**
 * React moves the elements of rows that change places, and a browser takes focus from an element that is moved. This
 * gives it back. A class, because only a class sees the page just before React changes it.
 */
export class KeepFocus extends Component<{ readonly children: ReactNode }> {
  override getSnapshotBeforeUpdate(): Element | null {
    return document.activeElement;
  }
  override componentDidUpdate(_props: unknown, _state: unknown, had: Element | null): void {
    giveBack(had);
  }
  override render(): ReactNode {
    return this.props.children;
  }
}

export interface KeepPlaceProps {
  readonly children: ReactNode;
  /** Changes when the conversation grows. A reader who is at the end of the page is then taken to the new end. */
  readonly follow?: unknown;
}

interface Place {
  readonly focus: Element | null;
  readonly atEnd: boolean;
  /** What the reader has in front of them, and where it is on the screen. */
  readonly seen: readonly (readonly [Element, number])[];
}

const NEAR = 8;
/**
 * Goes round a conversation in a page that scrolls. When something above the reader grows, shrinks or goes, what they
 * are looking at stays where it is on the screen; focus stays on what they are using; and a reader at the end follows
 * new text. It adds no element of its own.
 */
export class KeepPlace extends Component<KeepPlaceProps> {
  override componentDidMount(): void {
    // The browser's own anchoring would correct the same change a second time.
    document.documentElement.style.setProperty("overflow-anchor", "none");
  }
  override componentWillUnmount(): void {
    document.documentElement.style.removeProperty("overflow-anchor");
    document.body.style.removeProperty("min-height");
  }
  override getSnapshotBeforeUpdate(): Place {
    const page = document.documentElement;
    const bottom = page.scrollTop + page.clientHeight;
    document.body.style.removeProperty("min-height");
    const atEnd = page.scrollHeight - bottom < NEAR;
    // A page that gets shorter would pull its reader up with it, so it may not until the change is measured.
    document.body.style.minHeight = `${bottom}px`;
    if (page.scrollTop < bottom - page.clientHeight) page.scrollTop = bottom - page.clientHeight;
    const focus = document.activeElement;
    const seen: [Element, number][] = [];
    const add = (el: Element | null | undefined) => {
      if (!el || el === document.body || el === page) return;
      const { top, bottom: end } = el.getBoundingClientRect();
      if (end > 0 && top < page.clientHeight) seen.push([el, top]);
    };
    // What has focus is what is being used. Without it, what is a third of the way down, then further.
    if (focus !== document.body) add(focus);
    if (typeof document.elementFromPoint === "function") for (const part of [0.33, 0.5, 0.15, 0.7]) add(document.elementFromPoint(page.clientWidth / 2, page.clientHeight * part));
    return { focus, atEnd, seen };
  }
  override componentDidUpdate(before: KeepPlaceProps, _state: unknown, { focus, atEnd, seen }: Place): void {
    giveBack(focus);
    const page = document.documentElement;
    if (atEnd && !Object.is(before.follow, this.props.follow)) {
      document.body.style.removeProperty("min-height");
      page.scrollTop = page.scrollHeight;
      return;
    }
    const held = seen.find(([el]) => el.isConnected);
    const moved = held ? held[0].getBoundingClientRect().top - held[1] : 0;
    if (Math.abs(moved) >= 1) page.scrollTop += moved;
    // Room under a page that is now too short to stay where it is.
    document.body.style.minHeight = `${page.scrollTop + page.clientHeight}px`;
  }
  override render(): ReactNode {
    return this.props.children;
  }
}
