/** One answer on a page of its own: `?q=weather&theme=dark`. The packages to draw it with come from before.tsx or after.tsx. */
import type * as React from "@parergon/react";
import type * as Describe from "@parergon/react/describe";
import { createRoot } from "react-dom/client";
import { questions } from "./questions.ts";
import "./frame.css";

type Parts = Pick<typeof React, "ParergonMessage" | "ParergonProvider"> & Pick<typeof Describe, "readResult">;

export function show({ ParergonMessage, ParergonProvider, readResult }: Parts) {
  const asked = new URLSearchParams(location.search);
  const theme = asked.get("theme") === "dark" ? "dark" : "light";
  document.documentElement.style.colorScheme = theme;
  document.documentElement.dataset["theme"] = theme;
  const { id, text, result, fixes } = questions.find((q) => q.id === asked.get("q")) ?? questions[0]!;
  const { data, descriptors } = readResult(result, fixes ? { fixes } : {});
  createRoot(document.getElementById("root")!).render(
    <ParergonProvider theme={theme} motion="none">
      <ParergonMessage id={id} message={text} data={data} descriptors={descriptors} />
    </ParergonProvider>,
  );
}
