"use client";
/** What an agent remembers, and the choice to have it forget. */
import { Facts, Head, lines, Pill, text, unread } from "../packs/card.js";
import { words } from "../statement.js";
import { Alert, Answers, capital, isOpen, linesOf, one, pack, plainly, when } from "./shared.js";

const Memory = one(
  "Memory",
  'One thing an agent remembers: where it learned it, when it last used it, and what speaks against it. onKeep and onForget name the same action, with exactly these payloads: {"id": DATA, "answer": "keep"} and {"id": DATA, "answer": "forget"}, where DATA is the id of this very record.',
  { memory: text(["fact", "remembers", "content"], true), id: text(["memoryId"]), kind: text(["category", "type"]), from: text(["source", "origin"]), learned: text(["learnedAt", "createdAt", "savedAt"]), used: text(["lastUsed", "lastUsedAt"]), expires: text(["expiresAt"]), conflict: lines(["contradictedBy", "conflictsWith"]), status: text(["state"]) },
  (r, { id, act, hides, within, kept }) => {
    const against = linesOf(r.conflict);
    const dim = unread(r, "conflict") || against.length < (r.conflict?.length ?? 0);
    const over = r.status !== undefined && !isOpen(r.status) && !/^(active|saved|stored|current|kept|remembered)$/.test(plainly(r.status));
    return (
    <>
      <Head id={id} over={r.kind ? capital(words(r.kind)) : undefined} name={r.memory} aside={over ? <Pill>{capital(words(r.status!))}</Pill> : null} />
      {against.map((t, i) => (
        <Alert key={i}>{t}</Alert>
      ))}
      {dim && !within(["conflict"]) ? <Alert>Something speaks against this, and it could not be read.</Alert> : within(["conflict"]) ? <Alert>What speaks against this is withheld.</Alert> : null}
      <Facts of={[["Learned from", r.from], ["Learned", r.learned && when(r.learned).text], ["Last used", r.used && when(r.used).text], ["Kept until", r.expires && when(r.expires).text]]} />
      {r.from ? null : <p className="prg-x-note">{hides(["from"]) ? "Where it was learned is withheld." : "It does not say where this was learned."}</p>}
      {over || dim || within(["memory", "conflict", "status"]) || hides([]) ? null : <Answers id={r.id} about={{ ...r, used: undefined }} kept={kept} choices={[{ act: act("onKeep"), label: "Keep", answer: "keep", sent: "Your answer was sent" }, { act: act("onForget"), label: "Forget", answer: "forget", sent: "Your request was sent" }]} />}
    </>
    );
  },
  "interactive",
  ["onKeep", "onForget"],
);

export const memoryPack = pack("Memory", "What an agent remembers, and where it learned it.", { Memory });
