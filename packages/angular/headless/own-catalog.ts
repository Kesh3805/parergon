import { NgComponentOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, inject, input, type Type } from "@angular/core";
import { PRG_CONTEXT, PrgChildren, type Catalog, type CatalogEntry, type OwnComponents, type PrgPart } from "@parergon/angular";
import { AS_TABLE, asTable, CONTAINERS, standardDefinitions, twinOf, type StandardType } from "@parergon/core/catalog";

/** The app's component behind an entry made here. Kept by entry, so a catalog may be spread into another. */
const own = new WeakMap<CatalogEntry, Type<unknown>>();

/** A container the app has no component for: what it holds, and nothing around it. */
@Component({ selector: "prg-bare", imports: [PrgChildren], changeDetection: ChangeDetectionStrategy.OnPush, host: { style: "display: contents" }, template: `<prg-children [part]="part()" />` })
export class PrgBare {
  readonly part = input.required<PrgPart>();
}

/** A type the app has no component for, in the app's table; and that table, which may stand for the chart beside it. */
@Component({
  selector: "prg-as-table",
  imports: [NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `@if (said(); as part) {<ng-container *ngComponentOutlet="table(); inputs: { part }" />}`,
})
export class PrgAsTable {
  readonly part = input.required<PrgPart>();
  private readonly catalog = inject(PRG_CONTEXT).catalogNow;
  protected readonly table = computed(() => {
    const entry = this.catalog()["Table"];
    return (entry && own.get(entry)) ?? null;
  });
  protected readonly said = computed((): PrgPart | undefined => {
    const part = this.part();
    const { node } = part;
    const frame = part.frame();
    const siblings = Object.values(frame.nodes).find((n) => n.children.includes(node.id))?.children ?? [];
    const drawn = (type: string) => this.catalog()[type]?.component !== PrgAsTable;
    if (node.type !== "Table") {
      if (twinOf(frame, siblings, node.id, drawn)) return undefined;
      const table = asTable(node);
      return { ...part, node: table, props: table.props };
    }
    const chart = siblings.find((id) => twinOf(frame, siblings, id, drawn) === node.id);
    if (chart === undefined) return part;
    const props = { ...node.props, caption: frame.nodes[chart]!.props["title"] };
    return { ...part, node: { ...node, props }, props };
  });
}

export interface OwnCatalogOptions {
  /** Your components, by the type each one draws. `Table` is needed; the rest are better than a table. */
  readonly components: OwnComponents & Required<Pick<OwnComponents, "Table">>;
  /** Types of your own, from `defineComponent`. */
  readonly catalog?: Catalog;
}

/**
 * A catalog of your components only, for `provideParergon({ catalog })` or a message's `catalog`. Leave
 * Parergon's stylesheet out, and nothing on the page looks like ours.
 *
 * Automatic layout may still choose a type you have not connected. A container then draws only what it
 * holds, and a figure or a chart is said in your table, with the same numbers.
 */
export function ownCatalog({ components, catalog = {} }: OwnCatalogOptions): Catalog {
  const given = (type: StandardType) => components[type] as Type<unknown> | undefined;
  const entry = (type: StandardType, component: Type<unknown>): [string, CatalogEntry] => [type, { definition: standardDefinitions[type], component }];
  const table = entry("Table", PrgAsTable);
  own.set(table[1], given("Table")!);
  return Object.freeze({
    ...Object.fromEntries([
      ...CONTAINERS.map((type) => entry(type, given(type) ?? PrgBare)),
      ...AS_TABLE.map((type) => entry(type, given(type) ?? PrgAsTable)),
      ...(Object.keys(components) as StandardType[]).flatMap((type) => (given(type) ? [entry(type, given(type)!)] : [])),
      table,
    ]),
    ...catalog,
  });
}
