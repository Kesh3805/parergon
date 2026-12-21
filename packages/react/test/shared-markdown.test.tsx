/** React's Markdown, drawn to the files Angular's is compared with (packages/markdown/test/drawn). */
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { samples, serialize } from "@parergon/markdown/samples";
import { Markdown } from "../src/markdown/index.js";
import { ParergonProvider } from "../src/index.js";

afterEach(cleanup);

it.each(Object.entries(samples))("%s", async (name, text) => {
  const { container } = render(
    <ParergonProvider motion="none">
      <Markdown text={text} streaming={false} />
    </ParergonProvider>,
  );
  if (name === "math") await waitFor(() => expect(container.querySelector("math")).not.toBeNull(), { timeout: 5000 });
  await expect(serialize(container.querySelector(".prg-markdown")!)).toMatchFileSnapshot(`../../markdown/test/drawn/${name}.html`);
});
