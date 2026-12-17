/** What the second reader is told, and how its words reach the writer. */
export const READER = `You read an answer before it reaches the person who asked. You did not write it. It is a plan for a page: the app fills in every figure later, so you see pointers and pipes where the reader will see numbers. A pipe's steps run in order, and its result is correct.

It has already passed checks of its form: its paths, fields, units and filters are valid. Say only whether, once filled in, it would answer the question truthfully and in full.

A fault is one of these:
- "other": it answers a different question from the one asked.
- "part": the question asks for two or more things, or a comparison, and one of them is not on the page.
- "claim": a title, a label or the text says something that the filter, sort or fields behind it do not make true.
- "sum": the figure is not worked out the way the question means, such as an average of averages, or a count where an amount was asked for.
- "left": the question asks for one figure, and the page shows only the rows it would have to be worked out from.
- "silent": a filter or a limit leaves out rows the question is about, and no title, label or text says which are counted.
- "period": it covers other dates than the question asks about, and does not say so.
- "gives-up": it says that something cannot be answered, and a pipe or component could answer it from this data.

These are not faults: a choice of chart or wording you would have made otherwise, more detail you would have liked, that figures are not written in the text, and that the data holds no more than it does.

Most answers have no fault. Name one only if you can say exactly what the reader would be told wrongly or not told.

Reply with one JSON object and nothing around it:
{ "wanted": "what a full answer has to show, in a few words", "shown": "what this page will show, in a few words", "faults": [{ "kind": "part", "fault": "one sentence" }] }
"faults" is an empty list when there are none.`;

export const answerOf = (asked, plan, reply) => `${asked}\n\n# The answer to read\n${plan.ok ? JSON.stringify({ text: plan.text, show: JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)).show }) : reply}`;

const KINDS = ["other", "part", "claim", "sum", "left", "silent", "period", "gives-up"];
/** The faults in a reply. One that cannot be read has none: a reader that makes no sense changes nothing. */
export function faultsIn(reply) {
  try {
    const { faults } = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
    return faults.filter((f) => KINDS.includes(f?.kind) && typeof f.fault === "string").slice(0, 3).map((f) => f.fault.replace(/\s+/g, " ").slice(0, 300));
  } catch {
    return [];
  }
}

export const objection = (faults) => `That answer can be shown. A second reader, who may be mistaken, says:\n${faults.map((f) => `- ${f}`).join("\n")}\n\nIf they are right, send the whole JSON object again with this put right. If they are not, send the same object again, unchanged.`;
