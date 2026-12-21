/**
 * Loads, on demand, how the rarely needed components are drawn (dynamic-parts.tsx). Their definitions,
 * and so validation, stay in the first load. Its own module, so nothing that registers a component imports another that does.
 */
import { calculate } from "@parergon/core";
import { createElement, lazy, Suspense, type ComponentType } from "react";
import { useStreaming } from "../streaming.js";
import { UNAVAILABLE } from "../actions.js";
import { DataTable, Pick, pickedOf } from "../charts/index.js";
import { Icon } from "../icons.js";
import { onGrid, useGlide, usePillSlide, useReorder } from "../motion.js";
import type { ComponentRenderProps } from "../types.js";
import { Figure, Titled, ValueOrState } from "./figure.js";
import { formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf } from "./format.js";
import { isPlain, optionsOf } from "./options.js";

type Parts = ReturnType<typeof import("./dynamic-parts.js").default>;
let parts: Parts | undefined;
let loading: Promise<Parts> | undefined;
/** Loads how these components are drawn. The provider calls it as it mounts, so it is there before an answer is. */
export const loadDynamicParts = (): Promise<Parts> =>
  (loading ??= import("./dynamic-parts.js").then(
    (m) => (parts = m.default({ DataTable, Pick, pickedOf, Icon, onGrid, usePillSlide, useReorder, Figure, Titled, ValueOrState, formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf, isPlain, optionsOf, useGlide, calculate, useStreaming, UNAVAILABLE })),
  ));

/** Drawn at once when the part is here; until then (on a server, or in the first moment) its name holds the place. */
export function later(name: keyof Parts): ComponentType<ComponentRenderProps<Record<string, unknown>>> {
  const Lazy = lazy(() => loadDynamicParts().then((m) => ({ default: m[name] as unknown as ComponentType<ComponentRenderProps<Record<string, unknown>>> })));
  return (p) =>
    parts ? createElement(parts[name] as unknown as ComponentType<typeof p>, p) : (
      <Suspense fallback={<p className="prg-value-state">{String(p.props["title"] ?? p.props["label"] ?? "")}</p>}>
        <Lazy {...p} />
      </Suspense>
    );
}
