import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

const tries = vi.hoisted(() => ({ count: 0 }));
vi.mock("../src/markdown/index.js", () => {
  tries.count++;
  if (tries.count === 1) throw new Error("Failed to fetch");
  return { Markdown: ({ text }: { text: string }) => <p data-testid="drawn">{text}</p> };
});

const page = (id: string, markdown?: never) => (
  <>
    <h1>The host's own page</h1>
    <ParergonProvider onDiagnostic={said} {...(markdown ? { markdown } : {})}>
      <ParergonMessage message={`Words of ${id}`} id={id} />
    </ParergonProvider>
  </>
);
const said = vi.fn();

it("text whose module does not load is read as it is, leaves the host's page alone, and the next text tries again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { unmount } = render(page("one"));
  await vi.waitFor(() => expect(said).toHaveBeenCalledWith(expect.objectContaining({ code: "render.error" })));
  screen.getByRole("heading", { name: "The host's own page" });
  screen.getByText("Words of one");
  unmount();
  render(page("two"));
  expect((await screen.findByTestId("drawn")).textContent).toBe("Words of two");
});

it("a renderer that throws takes only its own text's styling with it", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(page("three", (() => { throw new RangeError("too much"); }) as never));
  screen.getByRole("heading", { name: "The host's own page" });
  screen.getByText("Words of three");
});
