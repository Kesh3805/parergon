/** Runs inside an experience boundary: their motion goes through the coordinator, and history stays still. */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defaultCatalog, ParergonProvider, registryFromCatalog } from "../src/index.js";
import { ParergonExperience } from "../src/experience/index.js";
import { compileArtifact, createRunStore, ParergonRun, useRun, type RunEvent } from "../src/runs/index.js";

const registry = registryFromCatalog(defaultCatalog);
const from = { v: 1, runId: "r" } as const;
const played: string[] = [];
beforeEach(() => {
  played.length = 0;
  Element.prototype.animate = vi.fn(function (this: Element) {
    played.push(this.className);
    return { finish() {} } as unknown as Animation;
  });
});
afterEach(() => {
  cleanup();
  delete (Element.prototype as Partial<Element>).animate;
});

function Live({ store, history }: { store: ReturnType<typeof createRunStore>; history?: boolean | undefined }) {
  const run = useRun(store);
  return <ParergonRun run={run} history={history ?? false} />;
}
const view = (store: ReturnType<typeof createRunStore>, history = false) =>
  render(
    <ParergonProvider registry={defaultCatalog}>
      <ParergonExperience profile="balanced">
        <Live store={store} history={history} />
      </ParergonExperience>
    </ParergonProvider>,
  );
const flush = () => act(async () => void (await Promise.resolve()));

it("plays a step's arrival, its mark settling and the artifact filling in, each once", async () => {
  const store = createRunStore({ registry });
  store.push({ ...from, seq: 0, type: "run.start" } as RunEvent);
  view(store);
  await act(async () => {
    store.push({ ...from, seq: 1, type: "artifact.reserved", artifactId: "a", kind: "figure", title: "Total" } as RunEvent);
    store.push({ ...from, seq: 2, type: "step.attempt", stepId: "s", attempt: 1, label: "Read", status: "running" } as RunEvent);
  });
  await flush();
  expect(played).toEqual(["prg-run-step"]);
  await act(async () => {
    store.push({ ...from, seq: 3, type: "step.attempt", stepId: "s", attempt: 1, status: "done" } as RunEvent);
    store.push({ ...from, seq: 4, type: "artifact.hydrated", artifactId: "a", revision: 1, surface: compileArtifact("a", { kind: "metric", label: "Total", path: "/t" }), data: { t: 1 } } as RunEvent);
  });
  await flush();
  expect(played).toEqual(["prg-run-step", "prg-run-mark", "prg-run-place"]);
});

it("moves nothing that was already there, or drawn from history", async () => {
  const store = createRunStore({ registry });
  store.push({ ...from, seq: 0, type: "run.start" } as RunEvent);
  store.push({ ...from, seq: 1, type: "step.attempt", stepId: "s", attempt: 1, label: "Read", status: "running" } as RunEvent);
  view(store, true);
  await flush();
  await act(async () => {
    store.push({ ...from, seq: 2, type: "step.attempt", stepId: "s", attempt: 1, status: "done" } as RunEvent);
  });
  await flush();
  expect(played).toEqual([]);
});
