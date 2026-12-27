import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideParergon } from "@parergon/angular";
import { inspectResult, ParergonToolAnswer } from "@parergon/angular/tool-answer";
import { describe, expect, it } from "vitest";
import { RESULTS } from "../../react/test/tool-results.js";

const order = (price: number, total: number) => ({ order_id: "A-1", currency: "USD", items: [{ name: "Mug", quantity: 2, price }], total, warehouse: "Hall 9" });

@Component({ imports: [ParergonToolAnswer], template: `<parergon-tool-answer [result]="result()" [amounts]="amounts()" (problem)="said.push($event.reason)"><b>as before</b></parergon-tool-answer>` })
class Host {
  readonly result = signal<unknown>(order(12.25, 24.5));
  readonly amounts = signal<"whole" | "cents" | undefined>(undefined);
  readonly said: string[] = [];
}
async function draw(set: (host: Host) => void = () => {}) {
  TestBed.configureTestingModule({ providers: [provideParergon({ theme: "dark" })] });
  const fixture = TestBed.createComponent(Host);
  set(fixture.componentInstance);
  await fixture.whenStable();
  return { fixture, host: fixture.componentInstance, at: fixture.nativeElement as HTMLElement };
}

describe("parergon-tool-answer", () => {
  it.each(RESULTS)("%s", (_, card, result) => expect(inspectResult(result).card?.type).toBe(card));

  it("draws a receipt, in the app's theme, and the rest of the record when asked", async () => {
    const { fixture, at } = await draw();
    expect(at.querySelector(".prg-receipt")?.textContent).toContain("$24.50");
    expect(at.querySelector("[data-parergon-theme=dark]")).toBeTruthy();
    expect(at.textContent).not.toContain("Hall 9");
    const all = at.querySelector("details")!;
    all.open = true;
    all.dispatchEvent(new Event("toggle"));
    await fixture.whenStable();
    expect(all.textContent).toContain("Hall 9");
  });
  it("makes no receipt of what may be cents, until it is told", async () => {
    const { fixture, host, at } = await draw((h) => h.result.set(order(1225, 2450)));
    expect([at.querySelector(".prg-receipt"), host.said.includes("cents-or-whole")]).toEqual([null, true]);
    host.amounts.set("cents");
    await fixture.whenStable();
    expect(at.querySelector(".prg-receipt")?.textContent).toContain("$24.50");
  });
  it("leaves words to the app", async () => {
    const { at } = await draw((h) => h.result.set("Done."));
    expect([at.textContent, at.querySelector("parergon-message")]).toEqual(["as before", null]);
  });
});
