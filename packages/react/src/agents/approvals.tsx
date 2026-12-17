"use client";
/**
 * What an agent asks of a person, and what would change. A card shows a request and passes on an answer. It never
 * carries anything out, and never says that something was: only your app knows that.
 */
import { structuralEqual } from "@parergon/core";
import { formatCell } from "../catalog/format.js";
import { any, Dropped, Facts, flag, Head, lines, list, num, Pill, price, Quiet, restOf, text, unclear, unread } from "../packs/card.js";
import { gapOf, tidy } from "../sets/shared.js";
import { words } from "../statement.js";
import { Alert, Answers, capital, isOpen, Lines, linesOf, listed, one, pack, plainly, Raw, safe, when, written } from "./shared.js";

const ENDS: readonly (readonly [string, "good" | "bad" | undefined, RegExp])[] = [
  ["Approved", "good", /^(approved|accepted|granted|allowed|authori[sz]ed)$/],
  ["Declined", "bad", /^(declined|denied|rejected|refused)$/],
  ["Expired", undefined, /^(expired|timedout|lapsed)$/],
];
/** What a person must not miss. When one of these is there and cannot be shown, there is nothing to agree to. */
const WEIGHTY = { action: "what it would do", target: "what it acts on", amount: "the amount", effects: "what it will do", scope: "what it can reach", risks: "what could go wrong", undo: "whether it can be undone", status: "whether it was answered" } as const;

const APPROVAL = {
  action: text(["request", "title", "summary"], true),
  id: text(["requestId", "approvalId"]),
  target: text(["resource", "recipient", "to"]),
  by: text(["agent", "requestedBy"]),
  why: text(["reason", "because"]),
  amount: num(["cost"]),
  effects: lines(["willDo", "consequences", "changes"]),
  risks: lines(["warnings"]),
  scope: lines(["permissions", "scopes"]),
  undo: flag(["reversible", "canUndo", "undoable"]),
  final: flag(["irreversible"]),
  expires: text(["expiresAt", "deadline"]),
  status: text(["state"]),
  decision: text(["outcome"]),
  approved: flag(),
  declined: flag(["rejected", "denied"]),
  decidedBy: text(["approvedBy", "answeredBy", "declinedBy", "rejectedBy"]),
  decided: text(["decidedAt", "approvedAt", "answeredAt", "declinedAt", "rejectedAt"]),
};

const Approval = one(
  "Approval",
  'Something an agent may do only if a person agrees: what, to what, why, and what would follow. effects, scope, risks: lists of texts. onApprove and onDecline name the same action, with exactly these payloads: {"id": DATA, "answer": "approve"} and {"id": DATA, "answer": "decline"}, where DATA is the id of this very record.',
  APPROVAL,
  (r, { id, act, hides, within, beyond, unit, mixed, raw, kept }) => {
    const ended = (said: string | undefined) => (said === undefined || isOpen(said) ? undefined : (ENDS.find(([, , is]) => is.test(plainly(said))) ?? ([capital(words(said)), undefined] as const)));
    // Asking again for an answer that was given is how something gets done twice.
    const over = ended(r.status) ?? ended(r.decision) ?? (r.declined ? ENDS[1] : r.approved ? ENDS[0] : r.decided !== undefined || r.decidedBy !== undefined ? (["Answered", undefined] as const) : undefined);
    const undo = r.final ? false : (r.undo ?? (r.final === false ? true : undefined));
    const has = { status: ["status", "decision", "approved", "declined"], undo: ["undo", "final"] } as const;
    const hidden = (Object.keys(WEIGHTY) as (keyof typeof WEIGHTY)[]).filter((n) => {
      const names: readonly string[] = n === "status" || n === "undo" ? has[n] : [n];
      return (
        (n === "status" && r.approved === false && r.status === undefined && r.decision === undefined) || // Not yet, or no? It does not say.
        names.some((x) => unread(r, x) || unclear(raw, APPROVAL, x)) ||
        within(n === "amount" ? ["amount", "currency"] : names) ||
        (n === "amount" && r.amount !== undefined && mixed !== undefined) ||
        ((n === "effects" || n === "risks" || n === "scope") && linesOf(r[n]).length < (r[n]?.length ?? 0))
      );
    });
    const missing = [...hidden.map((n) => WEIGHTY[n]), ...(beyond || hides([]) ? ["something else your app recorded"] : [])];
    // Whatever else the record holds is part of what is agreed to: the path of a file to delete, a second name for who gets it.
    const rest = restOf(raw, APPROVAL).map(([name, v]) => [capital(words(name)), safe(name, v)] as const);
    const brief = (v: unknown) => typeof v === "boolean" || typeof v === "number" || (typeof v === "string" && v.length <= 80);
    return (
      <>
        <Head id={id} over={r.by ? `${r.by} asks` : undefined} name={r.action} under={r.target} aside={over ? <Pill tone={over[1]}>{over[0]}</Pill> : <Pill tone="warn">Needs an answer</Pill>} />
        {r.amount === undefined ? null : (
          <div>
            <strong className="prg-a-amount">{price(r.amount, unit)}</strong>
            {unit === undefined && !hidden.includes("amount") ? <p className="prg-x-note">It does not say in which currency.</p> : null}
          </div>
        )}
        {r.why ? <p>{r.why}</p> : null}
        <Lines name="What it will do" of={r.effects} />
        <Lines name="What it can reach" of={r.scope} />
        <Lines name="What could go wrong" of={r.risks} tone="bad" />
        <Facts of={rest.filter(([, v]) => brief(v)).map(([name, v]) => [name, typeof v === "boolean" ? (v ? "Yes" : "No") : typeof v === "string" ? written(when(v).text) : formatCell(v)])} />
        {rest.filter(([, v]) => !brief(v)).map(([name, v]) => (
          <Raw key={name} name={name} value={v} />
        ))}
        {missing.length > 0 ? <Alert>{`Missing here: ${missing.join(", ")}.${over ? "" : " It cannot be answered without that."}`}</Alert> : null}
        {over || hidden.includes("undo") ? null : undo === false ? <Alert>This cannot be undone.</Alert> : <Quiet>{undo ? "This can be undone" : "It does not say whether this can be undone"}</Quiet>}
        <Facts of={[["Answer by", over ? undefined : r.expires && when(r.expires).text], ["Answered by", over && r.decidedBy], ["Answered", over && r.decided && when(r.decided).text]]} />
        {over || missing.length > 0 ? null : (
          <Answers
            id={r.id}
            about={raw}
            kept={kept}
            every
            choices={[
              { act: act("onApprove"), label: "Approve", answer: "approve", sent: "Your approval was sent", primary: true },
              { act: act("onDecline"), label: "Decline", answer: "decline", sent: "Your answer was sent" },
            ]}
          />
        )}
      </>
    );
  },
  "interactive",
  ["onApprove", "onDecline"],
);

const CHANGE = { field: text(["name", "key", "path", "label"], true), before: any(["old", "was", "previous", "from"]), after: any(["new", "now", "to"]), unit: text(["currency"]), op: text(["operation"]), value: any() };
const KINDS = { add: "added", create: "added", insert: "added", remove: "removed", delete: "removed", replace: "changed", update: "changed", set: "changed" } as const;
const shown = (v: unknown, unit: string | undefined) => (typeof v === "number" ? price(v, unit) : typeof v === "boolean" ? (v ? "Yes" : "No") : typeof v === "string" ? formatCell(v) : written(v));

const Changes = one(
  "Changes",
  "What would change, or did: each field before and after, with the difference between two numbers. changes: {field, before, after}; leave before out for something new, after for something taken away. Each row names its own unit.",
  { title: text(["name", "action", "target"], true), changes: list(["diff", "edits", "fields"], true, CHANGE), currency: text() },
  (r, { id, read }) => {
    const rows = r.changes!.map((c) => read(c, CHANGE)).filter((c) => c.field !== undefined).map((x) => {
      // A patch: { op: "replace", path, value }. It does not say what was there, and that is not the same as nothing.
      const op = Object.entries(KINDS).find(([name]) => name === x.op?.toLowerCase())?.[1];
      const c = { ...x, after: x.after ?? (op ? x.value : undefined) };
      const kind = unread(x, "before", "after", "value") ? "withheld" : op ? op : c.before === undefined && c.after === undefined ? "empty" : c.before === undefined ? "added" : c.after === undefined ? "removed" : structuralEqual(c.before, c.after) ? "same" : "changed";
      const by = kind === "changed" && typeof c.before === "number" && typeof c.after === "number" ? tidy(c.after - c.before) : undefined;
      return { ...c, kind, by, gone: [unread(x, "before"), unread(x, "after", "value")] as const };
    });
    const says = ["changed", "added", "removed"].map((k) => [k, rows.filter((c) => c.kind === k).length] as const).map(([k, n]) => n > 0 && `${n} ${k}`);
    const blank = rows.filter((c) => c.kind === "empty").length;
    const part = (tag: "del" | "ins", value: unknown, gone: boolean, of: string | undefined) => {
      const Tag = tag;
      return value === undefined && !gone ? null : (
        <Tag>
          <span className="prg-sr">{tag === "del" ? "Before: " : "After: "}</span>
          <bdi>{gone ? "Not shown" : shown(value, of)}</bdi>
        </Tag>
      );
    };
    return (
      <>
        <Head id={id} name={r.title} under={rows.some((c) => c.kind === "withheld") ? "Part of this is withheld" : listed(...says, blank > 0 && `${blank} without a value before or after`) || (rows.length === r.changes!.length ? "Nothing changes" : undefined)} />
        <dl className="prg-a-diff">
          {rows.map((c, i) => (
            <div key={i} data-kind={c.kind}>
              <dt>
                <bdi>{c.field}</bdi>
                {c.kind === "added" || c.kind === "removed" ? <small>{capital(c.kind)}</small> : null}
              </dt>
              <dd>
                {c.kind === "same" ? (
                  <span>{`${shown(c.after, c.unit)}, unchanged`}</span>
                ) : c.kind === "empty" ? (
                  <span>What changes is not said</span>
                ) : (
                  <>
                    {part("del", c.before, c.gone[0], c.unit)}
                    {part("ins", c.after, c.gone[1], c.unit)}
                    {c.by === undefined ? null : <small>{`${c.by > 0 ? "+" : ""}${price(...gapOf(c.by, c.unit))}`}</small>}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <Facts of={[["Currency", r.currency]]} />
        <Dropped count={r.changes!.length - rows.length} what="change" />
      </>
    );
  },
);

export const approvalPack = pack("Approvals", "What an agent asks, and what would change.", { Approval, Changes });
