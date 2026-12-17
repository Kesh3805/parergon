/** What a reply comes to: whether it can be read, whether the checker takes it, and, apart from both, whether the page it makes is right. */
import { defaultCatalog, ParergonMessage, ParergonProvider } from "@parergon/react";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog } from "@parergon/react/packs";
import { checkPlan, readPlan } from "@parergon/react/prompt";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export const everything = Object.assign({}, defaultCatalog, extraCatalog, businessCatalog);

const INLINE = /<\/?(span|strong|b|i|em|data|time|tspan|abbr|bdi|small|sup|sub|a)\b[^>]*>/g;
const textOf = (html) => html.replace(/<style[\s\S]*?<\/style>/g, "").replace(INLINE, "").replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** The page as a reader has it, drawn by the engine whatever the checker thinks. */
export function pageOf(plan, data) {
  const parts = [...(plan.text ? [{ type: "text", id: "t", text: plan.text }] : []), ...(plan.surface ? [{ type: "surface", id: plan.surface.id, surface: plan.surface }] : [])];
  return textOf(renderToStaticMarkup(createElement(ParergonProvider, { registry: everything }, createElement(ParergonMessage, { message: { id: "m", parts, data, status: "complete" } }))));
}

export function score(test, reply) {
  const plan = readPlan(typeof reply === "string" ? reply : JSON.stringify(reply));
  if (!plan.ok) return { read: false, accepted: false, right: false, misleads: false, problems: [plan.problem], page: "" };
  const problems = plan.surface ? checkPlan(plan.surface, everything, { data: test.data, words: test.words, notes: test.notes }) : [];
  const page = pageOf(plan, test.data);
  const misleads = (test.never ?? []).some((r) => r.test(page));
  const faults = [...(test.shows ?? []).filter((r) => !r.test(page)).map((r) => `does not show ${r}`), ...(test.never ?? []).filter((r) => r.test(page)).map((r) => `shows ${r}`)];
  // A refused part leaves a line in its place. Nothing false is shown, and nothing is answered.
  if (/could not be shown/.test(page)) faults.push("a part was refused");
  return { read: true, accepted: problems.length === 0, right: faults.length === 0, misleads, problems, faults, page };
}
