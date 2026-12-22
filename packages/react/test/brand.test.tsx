import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { checkBrand, contrast } from "../src/brand-check.js";
import { brands } from "../src/brand-check.js";
import { ParergonMessage, ParergonProvider, type Brand } from "../src/index.js";

describe("Branded themes (PRD §12)", () => {
  it("computes WCAG contrast", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
    expect(contrast("red", "#ffffff")).toBeUndefined();
  });

  it.each(Object.entries(brands))("the %s preset passes WCAG AA in light and dark", (_, brand) => {
    expect(checkBrand(brand)).toEqual([]);
  });

  it("the default tokens pass too", () => {
    expect(checkBrand({ name: "Default" })).toEqual([]);
  });

  it("reports pairs that fail", () => {
    const issues = checkBrand({ name: "Pale", light: { accent: "#9db4ff" } });
    expect(issues).toContainEqual(expect.objectContaining({ scheme: "light", pair: "accent on background", needed: 4.5 }));
    expect(issues.some((i) => i.kind === "contrast" && i.pair === "accent contrast on accent")).toBe(true);
  });

  it("applies a brand as per-scheme custom properties on the message root", () => {
    const { container } = render(
      <ParergonProvider theme="dark" brand={brands.ember}>
        <ParergonMessage message="Hello" mode="markdown" />
      </ParergonProvider>,
    );
    const root = container.querySelector<HTMLElement>(".prg-message")!;
    expect(root.dataset.parergonBrand).toBe("Ember");
    expect(root.style.getPropertyValue("--prg-brand-l-accent")).toBe("#b23c17");
    expect(root.style.getPropertyValue("--prg-brand-d-accent")).toBe("#ff9b73");
    expect(root.style.getPropertyValue("--prg-radius")).toBe("16px");
    expect(root.style.getPropertyValue("--prg-brand-l-s1")).toBe("#b23c17");
    expect(root.style.getPropertyValue("--prg-brand-d-s2")).toBe("#4f86f0");
  });

  it("drops colour values that are not plain colours", () => {
    const hostile = { name: "X", light: { accent: "red;background:url(https://evil.example/x)", text: "#123456" } } as Brand;
    const { container } = render(
      <ParergonProvider brand={hostile}>
        <ParergonMessage message="Hi" mode="markdown" />
      </ParergonProvider>,
    );
    const root = container.querySelector<HTMLElement>(".prg-message")!;
    expect(root.style.getPropertyValue("--prg-brand-l-accent")).toBe("");
    expect(root.style.getPropertyValue("--prg-brand-l-text")).toBe("#123456");
  });

  it("renders unbranded with no inline style", () => {
    const { container } = render(<ParergonMessage message="Hi" mode="markdown" />);
    expect(container.querySelector(".prg-message")!.getAttribute("style")).toBeNull();
  });
});
