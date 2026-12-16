import { DEFAULT_LIMITS, fromA2UI, normalizeMessage, PARERGON_A2UI_CATALOG, A2UI_BASIC_CATALOG } from "@parergon/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type Diagnostic } from "../src/index.js";

const registry = registryFromCatalog(defaultCatalog);
const policy = { actions: ["a2ui"] };
const dir = join(import.meta.dirname, "a2ui");
const examples = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));

/** What the official examples use that is refused or not honoured. Anything else they use works. */
const NOT_HONOURED: { readonly [example: string]: readonly string[] } = {
  "advanced-form-validator": ["checks"],
  "live-invitation-builder": ["image description", "live text"],
  "login-form": ["checks", "password"],
  "scaffold-formatted-text": ["live text"],
  "scaffold-simple-login-form": ["password"],
  ...Object.fromEntries(
    ["chat-message", "contact-card", "movie-card", "music-player", "podcast-episode", "product-card", "purchase-complete", "recipe-card", "restaurant-card", "sports-player", "track-list", "user-profile"].map((name) => [name, ["image description"]]),
  ),
};
const kind = (d: Diagnostic): string =>
  d.message.startsWith("Input checks") ? "checks" : d.message.startsWith("The image has no") ? "image description" : d.message.startsWith("A value computed") ? "live text" : d.message.includes("password") ? "password" : `${d.code}: ${d.message}`;

describe("A2UI's official 1.0 examples", () => {
  it("are all here", () => expect(examples).toHaveLength(43));

  it.each(examples)("%s", (name) => {
    const { messages } = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8")) as { messages: unknown[] };
    const { message, diagnostics } = fromA2UI(messages, { registry, policy, timeZone: "UTC" });
    expect([...new Set(diagnostics.filter((d) => d.severity !== "info").map(kind))].sort()).toEqual(NOT_HONOURED[name] ?? []);

    const checked = normalizeMessage(message, { limits: DEFAULT_LIMITS, registry, policy });
    expect(checked.ok && checked.message.refused).toBe(undefined);

    const problems: Diagnostic[] = [];
    const { container } = render(
      <ParergonProvider actions={{ a2ui: { handler: () => undefined } }} onDiagnostic={(d) => problems.push(d)}>
        <ParergonMessage message={message} />
      </ParergonProvider>,
    );
    expect(problems).toEqual([]);
    expect(container.querySelector(".prg-fallback, .prg-omitted")).toBeNull();
    expect(container.textContent).not.toBe("");
  });
});

it("sends an A2UI event with what the user typed", async () => {
  const handler = vi.fn();
  const { message } = fromA2UI(
    [
      {
        version: "1.0",
        createSurface: {
          surfaceId: "s",
          catalogId: A2UI_BASIC_CATALOG,
          dataModel: { form: { name: "Ada" } },
          components: [
            { id: "root", component: "Column", children: ["name", "echo", "save", "total"] },
            { id: "name", component: "TextField", label: "Name", value: { "@path": "/form/name" } },
            { id: "echo", component: "Text", text: { "@path": "/form/name" } },
            { id: "save", component: "Button", child: "label", action: { event: { name: "save", context: { name: { "@path": "/form/name" } } } } },
            { id: "label", component: "Text", text: "Save" },
            { id: "total", "@catalogId": PARERGON_A2UI_CATALOG, component: "Kpi", label: "Revenue", unit: "USD", value: { "@path": "/host/revenue" } },
          ],
        },
      },
    ],
    { registry, policy, hostData: { revenue: 522000 } },
  );
  render(
    <ParergonProvider actions={{ a2ui: { handler } }}>
      <ParergonMessage message={message} />
    </ParergonProvider>,
  );
  const field = screen.getByLabelText("Name") as HTMLInputElement;
  expect(field.value).toBe("Ada");
  fireEvent.change(field, { target: { value: "Grace" } });
  expect(screen.getByText("Grace")).toBeTruthy(); // text bound to the same path follows the input
  expect(screen.getByText(/522/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await vi.waitFor(() => expect(handler).toHaveBeenCalledOnce());
  expect(handler.mock.calls[0]![0]).toEqual({ name: "save", surfaceId: "s", sourceComponentId: "save", context: { name: "Grace" } });
});
