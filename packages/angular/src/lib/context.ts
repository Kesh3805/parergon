import { InjectionToken, isSignal, signal, type Provider, type Signal, type Type } from "@angular/core";
import { diag, type DataDescriptor, type Diagnostic, type UrlPolicy } from "@parergon/core";
import type { Brand } from "@parergon/core/brand";
import type { HostActions } from "./actions.js";
import type { Catalog } from "./catalog.js";

export type ParergonTheme = "system" | "light" | "dark";
export type ParergonMotion = "auto" | "none";

/** What every message in an app, a route or a component shares. An input on the message itself wins. */
export interface ParergonConfig {
  readonly theme?: ParergonTheme;
  /** The components an answer may use. Default: `defaultCatalog`; spread it to add your own. */
  readonly catalog?: Catalog;
  /** What a Button or a Form may run, by name. */
  readonly actions?: HostActions;
  /** Which links and images may be followed. Default: https, http and mailto links; no images. */
  readonly urlPolicy?: UrlPolicy;
  /** Fields of your data that hold money in cents, when their names do not say so. */
  readonly cents?: readonly string[];
  /** Your colours, fonts and corners. See `brands` and `checkBrand` in `@parergon/angular/brand`. */
  readonly brand?: Brand;
  /** "auto" (default): blocks settle in as they stream, unless the reader asks for less motion. "none": they appear. */
  readonly motion?: ParergonMotion;
  /** Draws Markdown in place of the built-in component. It takes two inputs, `text` and `streaming`. */
  readonly markdown?: Type<unknown>;
  /** Everything refused, corrected or failed, in any message. */
  readonly onDiagnostic?: (d: Diagnostic) => void;
}

export const PRG_CONFIG = new InjectionToken<Signal<ParergonConfig>>("PrgConfig");

/**
 * Shared settings for every message below: in `bootstrapApplication`, a route or a component's `providers`.
 * Give an object, or a function that may `inject` your services and return an object or a signal of one,
 * so a theme switch or a sign-in reaches every answer on the page.
 */
export function provideParergon(config: ParergonConfig | (() => ParergonConfig | Signal<ParergonConfig>)): Provider {
  return {
    provide: PRG_CONFIG,
    useFactory: () => {
      const given = typeof config === "function" ? config() : config;
      return isSignal(given) ? given : signal(given).asReadonly();
    },
  };
}

/** What the parts of one message need of it. The message provides it. */
export interface PrgContext {
  readonly catalogNow: Signal<Catalog>;
  readonly urlPolicyNow: Signal<UrlPolicy | undefined>;
  readonly markdownNow: Signal<Type<unknown> | undefined>;
  readonly descriptorsNow: Signal<readonly DataDescriptor[] | undefined>;
  readonly arrival: PrgArrival;
  report(diagnostic: Diagnostic): void;
}
export const PRG_CONTEXT = new InjectionToken<PrgContext>("PrgContext");

/** The motion of one message: whether anything in it may move, and which blocks have just landed. */
export interface PrgArrival {
  /** True once the first render is over and motion is on: what was there already does not move. */
  moves(): boolean;
  /** Marks a block that has just arrived, if the answer is streaming. */
  mark(el: HTMLElement): void;
}

export const renderError = (type: string, error: unknown, at?: Parameters<typeof diag>[3]): Diagnostic => diag("render.error", "error", `Component "${type}" failed to render: ${error instanceof Error ? error.name : "error"}`, at);
