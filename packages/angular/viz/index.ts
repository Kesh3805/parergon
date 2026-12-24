/** Larger charts with a table view, a shared highlight and a span to ask about. Their look is in `@parergon/angular/viz.css`. */
export { ParergonChart } from "./chart.component.js";
export { PRG_VIZ_HIGHLIGHT, PrgVizGroup, PrgVizHighlight } from "./highlight.directive.js";
export { canvasPainter, easingOf, frameFor, svgPainter, type ChartAdapter, type ChartTransition, type PlotBounds, type VizTheme } from "./painters.js";
export * from "@parergon/core/viz";
export type { AskContext } from "@parergon/core/grid";
