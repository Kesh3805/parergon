/** Cards for figures a reader can question, compare, plan with and decide on. Styles in `extras.css`. */
import type { Catalog } from "@parergon/angular";
import { drawable } from "@parergon/angular/cards";
import * as shared from "@parergon/cards/extras";

/** Figures a reader can question. */
export const insightSet: Catalog = drawable(shared.insightSet);
export const workSet: Catalog = drawable(shared.workSet);
export const analysisSet: Catalog = drawable(shared.analysisSet);
export const chartSet: Catalog = drawable(shared.chartSet);
export const compareSet: Catalog = drawable(shared.compareSet);
export const planSet: Catalog = drawable(shared.planSet);
export const decisionSet: Catalog = drawable(shared.decisionSet);
/** All seven sets. Add it to your catalog: `{ ...defaultCatalog, ...extraCatalog }`. */
export const extraCatalog: Catalog = drawable(shared.extraCatalog);
