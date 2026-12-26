/**
 * Every name an app can import from the Angular package. A change here is a change to what people rely on:
 * look at it, say it in the changelog, and only then run `vitest run -u test/api.test.ts`.
 */
const entries = import.meta.glob<object>(["../src/public-api.ts", "../{adapters,agents,ask,ask/server,ask/sql,brand,cards,decide,describe,experience,extras,feed,gate,grid,headless,packs,prompt,runs,viz}/index.ts"]);

it("has an entry for each folder that is published", () => expect(Object.keys(entries)).toHaveLength(20));
it.each(Object.entries(entries))("%s", async (_, load) => {
  expect(Object.keys(await load()).sort().join(" ")).toMatchSnapshot();
});
