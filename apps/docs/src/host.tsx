/**
 * What the examples on this site get for "@parergon/react": the package itself, with a provider that
 * also follows the site's theme and wears its brand. An example that sets either keeps its own.
 */
import { ParergonProvider as Provider, type MarkdownRenderer, type ParergonProviderProps } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { useSyncExternalStore } from "react";
import { getTheme, onTheme } from "./theme";

export * from "@parergon/react";

let markdown: MarkdownRenderer | undefined;
/** Given before an example with Markdown is drawn, so its text does not change shape on arrival. */
export const setMarkdown = (renderer: MarkdownRenderer) => void (markdown = renderer);

export function ParergonProvider(props: ParergonProviderProps) {
  const theme = useSyncExternalStore(onTheme, getTheme, () => "system" as const);
  return <Provider theme={theme} brand={brands.gallery} {...(markdown ? { markdown } : {})} {...props} />;
}
