/**
 * React writes its definitions beside its components (where they cost least on first load), and
 * Angular takes them from core. They must be the same rules: a model told one set cannot be checked
 * by another. This compares every field of every shared definition, prop schemas included.
 */
import { describeSchema, standardDefinitions } from "@parergon/core/catalog";
import { expect, it } from "vitest";
import { defaultCatalog } from "../src/index.js";

const shape = (d: object) => {
  const { props, ...rest } = d as { props?: unknown };
  return { ...rest, props: describeSchema(props as never) };
};

it.each(Object.keys(standardDefinitions))("%s is defined the same in React and in core", (type) => {
  const react = defaultCatalog[type]?.definition;
  expect(react, `${type} is in the React catalog`).toBeDefined();
  const core = standardDefinitions[type as keyof typeof standardDefinitions];
  expect(shape(react!)).toEqual(shape(core));
});
