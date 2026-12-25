/** Cards grouped by the business that needs them. Styles in `extras.css` and `packs.css`. */
import type { Catalog } from "@parergon/angular";
import { drawable } from "@parergon/angular/cards";
import * as shared from "@parergon/cards/packs";

export { compose, suggest, type PackName, type Part, type Suggestion } from "@parergon/cards/packs";

export interface Pack extends Omit<shared.Pack, "catalog"> {
  /** The cards made for this business and the general ones it needs, ready to give to `provideParergon`. */
  readonly catalog: Catalog;
}
const pack = (p: shared.Pack): Pack => Object.freeze({ ...p, catalog: drawable(p.catalog) });

/** Every card made for a business, in one catalog. */
export const businessCatalog: Catalog = drawable(shared.businessCatalog);
export const packs: { readonly [K in shared.PackName]: Pack } = Object.freeze({
  shop: pack(shared.packs.shop),
  travel: pack(shared.packs.travel),
  money: pack(shared.packs.money),
  support: pack(shared.packs.support),
  food: pack(shared.packs.food),
  health: pack(shared.packs.health),
  property: pack(shared.packs.property),
  learning: pack(shared.packs.learning),
  sales: pack(shared.packs.sales),
  events: pack(shared.packs.events),
  team: pack(shared.packs.team),
});
/** For a model able to design: give it beside a pack, not in place of one. */
export const designCatalog: Catalog = drawable(shared.designCatalog);
