interface Tree {
  readonly tagName?: string;
  readonly value?: string;
  readonly children?: readonly unknown[];
}
const treesIn = (tree: Tree): readonly Tree[] => (tree.children ?? []) as readonly Tree[];
const textOf = (tree: Tree): string => tree.value ?? treesIn(tree).map(textOf).join("");
/** "Table: Month, Revenue". Two tables on a page are told apart by their columns. */
export function tableName(table: Tree): string {
  const [row] = treesIn(treesIn(table).find((t) => t.tagName === "thead") ?? {}).filter((t) => t.tagName === "tr");
  const names = treesIn(row ?? {}).filter((t) => t.tagName === "th").map((t) => textOf(t).trim()).filter(Boolean);
  return ["Table", names.join(", ")].filter(Boolean).join(": ");
}
