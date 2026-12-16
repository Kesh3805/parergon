/** Looking into data, and not only at it. Each opens with its answer in words for a reader who is no statistician. */
import { s } from "../catalog/schema.js";
import type { Catalog } from "../types.js";
import { BoxPlot } from "./boxplot.js";
import { BreakEven } from "./breakeven.js";
import { ControlChart } from "./control.js";
import { Experiment } from "./experiment.js";
import { Histogram } from "./histogram.js";
import { Pareto } from "./pareto.js";
import { Projection } from "./projection.js";
import { Retention } from "./retention.js";
import { Sensitivity } from "./sensitivity.js";
import type { Entry } from "./shared.js";
import { WhatIf } from "./whatif.js";

const rows = s.array(s.any()).optional();
const unit = s.string().optional();
const figure = s.nullableNumber().optional();
const look = (type: string, component: unknown, description: string, shape: Parameters<typeof s.object>[0], bound: readonly string[] = ["data"]): Entry => ({
  definition: { type, role: "data", description, props: s.object({ title: s.string(), ...(bound.includes("data") ? { data: rows } : {}), ...shape }), bindable: [...bound], requiresBinding: [...bound], a11y: { nameProp: "title" } },
  component: component as never,
});

export const analysisSet: Catalog = Object.freeze({
  Histogram: look("Histogram", Histogram, "How many rows fall in each range of a value: response times, order sizes, ages. It picks the ranges and says where the middle half lies. For one measure over many rows.", { value: s.string(), unit }),
  Projection: look("Projection", Projection, "What happened and what is expected, when the data already holds the forecast. x: the date or period. actual, expected: the two fields. low, high: the fields with the ends of the range. chance: how often the range should hold, if the data says. Never for a forecast of your own.", { x: s.string(), actual: s.string(), expected: s.string(), low: s.string().optional(), high: s.string().optional(), chance: figure, unit }, ["data", "chance"]),
  BoxPlot: look("BoxPlot", BoxPlot, "How a value spreads within each group, side by side: delivery days by carrier. by: the field to group on. It shows the middle value, the middle half and what lies far out.", { by: s.string(), value: s.string(), unit }),
  Retention: look("Retention", Retention, "Who is still there as time goes on, for each group that began together. The data has one row for each group and period. cohort: the field with the group; age: the field with how many periods have passed, 0 at the start; people: the field with how many were there. every: what one period is.", { cohort: s.string(), age: s.string(), people: s.string(), every: s.literal("day", "week", "month").optional() }),
  ControlChart: look("ControlChart", ControlChart, "Whether a measure over time is behaving as usual. It works out the usual range and marks what falls outside. x: the date or period. It takes 20 points or more.", { x: s.string(), value: s.string(), unit }),
  Pareto: look("Pareto", Pareto, "Which few causes make up most of a total: defects by cause, tickets by topic. It sorts them and adds them up. Rows of one name are added together.", { name: s.string(), value: s.string(), unit }),
  Sensitivity: look("Sensitivity", Sensitivity, "Which assumption moves a result most. Each row is an assumption; low, high: the fields with what the result would be at its two ends; base: the result today.", { name: s.string(), low: s.string(), high: s.string(), base: figure, unit }, ["data", "base"]),
  Experiment: look("Experiment", Experiment, "Whether a test found a difference. Each row is a version, the one to beat first; people: the field with how many saw it; did: the field with how many of them did the thing. It works out each share and how sure the gap is. aim: lower when less is better.", { name: s.string(), people: s.string(), did: s.string(), aim: s.literal("higher", "lower").optional() }),
  BreakEven: look("BreakEven", BreakEven, "How many must be sold to cover the costs, with a slider for other amounts. fixed: costs that do not depend on how many; price, cost: of each one; now: how many are sold today. noun: what is sold, such as cups.", { fixed: figure, price: figure, cost: figure, now: figure, noun: s.string().optional(), unit }, ["fixed", "price", "cost", "now"]),
  WhatIf: {
    definition: {
      type: "WhatIf",
      role: "data",
      description:
        'One to four figures that multiply to a result, which the reader can move: visitors × conversion × order value. factors binds a name to each, such as {"Visitors": {"path": "/visitors"}}; units may give each a unit, with "%" or "ratio" for a rate. less: a fixed amount taken off the result, called lessLabel. unit: of the result. Only for figures that truly multiply.',
      props: s.object({ title: s.string(), factors: s.any().optional(), units: s.any().optional(), less: figure, lessLabel: s.string().optional(), unit }),
      bindable: ["factors", "less"],
      requiresBinding: ["less"],
      requiresBindings: ["factors"],
      a11y: { nameProp: "title" },
    },
    component: WhatIf as never,
  },
});
