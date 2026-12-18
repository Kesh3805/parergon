/** The experience layer: the host sets how it feels, the reader's setting wins, recipes are data. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { checkRecipe, DEFAULT_EXPERIENCE, ParergonExperience, PROFILES, resolveExperience, useMotion } from "../src/experience/index.js";

afterEach(cleanup);

it("is quiet by default, and every profile names a recipe for every event", () => {
  expect(DEFAULT_EXPERIENCE.profile).toBe("quiet");
  for (const p of Object.values(PROFILES)) for (const r of Object.values(p)) expect(checkRecipe("tool.start", r).ok).toBe(true);
});

it("takes recipes as bounded data and says why it refuses one", () => {
  expect(checkRecipe("tool.start", { primitive: "rise", durationMs: 200 })).toEqual({ ok: true, recipe: { primitive: "rise", durationMs: 200 } });
  expect(checkRecipe("tool.start", { primitive: "rise", durationMs: 5000 })).toMatchObject({ ok: false });
  expect(checkRecipe("tool.start", { primitive: "spin", durationMs: 200 })).toMatchObject({ ok: false });
  expect(checkRecipe("tool.start", { primitive: "fade", durationMs: 200, css: "color:red" })).toEqual({ ok: false, reason: 'The recipe for tool.start has "css", which recipes cannot set' });
  expect(checkRecipe("page.explode", { primitive: "fade", durationMs: 100 })).toMatchObject({ ok: false });
  const x = resolveExperience(DEFAULT_EXPERIENCE, { recipes: { "tool.start": { primitive: "spin" as never, durationMs: 1 } } });
  expect(x.recipes["tool.start"]).toEqual(PROFILES.quiet["tool.start"]);
  expect(x.refused).toHaveLength(1);
});

it("lets the nearest boundary choose, but never turn motion back on", () => {
  const outer = resolveExperience(DEFAULT_EXPERIENCE, { motion: { reducedMotion: "reduce" } });
  const inner = resolveExperience(outer, { profile: "expressive", motion: { reducedMotion: "system" } });
  expect(inner.profile).toBe("expressive");
  expect(inner.recipes["artifact.hydrate"]).toEqual(PROFILES.expressive["artifact.hydrate"]);
  expect(inner.reducedMotion).toBe("reduce");
  expect(resolveExperience(DEFAULT_EXPERIENCE, { motion: { durationScale: 9 } }).durationScale).toBe(2);
});

function Probe() {
  const m = useMotion("artifact.hydrate");
  return <output>{`${m.animate} ${m.recipe.primitive} ${m.durationMs}`}</output>;
}

it("sets variables and attributes for the stylesheet, and tells components whether to move", () => {
  render(
    <ParergonExperience profile="balanced" motion={{ durationScale: 2 }}>
      <Probe />
      <ParergonExperience motion={{ reducedMotion: "reduce" }}>
        <Probe />
      </ParergonExperience>
    </ParergonExperience>,
  );
  const [outer, inner] = screen.getAllByRole("status");
  expect(outer!.textContent).toBe("true rise 640");
  expect(inner!.textContent).toBe("false rise 0");
  const box = document.querySelector<HTMLElement>(".prg-experience")!;
  expect(box.dataset.prgProfile).toBe("balanced");
  expect(box.getAttribute("data-prg-m-artifact-hydrate")).toBe("rise");
  expect(box.style.getPropertyValue("--prg-m-artifact-hydrate-ms")).toBe("640ms");
  expect(document.querySelectorAll(".prg-experience")[1]!.hasAttribute("data-prg-reduce")).toBe(true);
});
