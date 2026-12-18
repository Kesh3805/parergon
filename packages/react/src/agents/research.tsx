"use client";
/** Where an answer comes from: one source, all of them, claims beside their evidence, and the whole brief. */
import { any, Dropped, Facts, Head, isRecord, lines, list, Pill, Quiet, text, unread } from "../packs/card.js";
import { plural } from "../sets/shared.js";
import { words } from "../statement.js";
import { Away, capital, Lines, linesOf, listed, many, More, one, pack, plainly, siteOf, when } from "./shared.js";

/** Only whole words for it: "unofficial" and "not primary" are neither. */
const kindOf = (kind: string | undefined) => (kind === undefined ? undefined : /^(primary|official|original|firstparty)(source|document|reporting|research)?$/.test(plainly(kind)) ? "primary" : /^(secondary|thirdparty)(source|document|reporting)?$/.test(plainly(kind)) ? "secondary" : words(kind).toLowerCase());
const SITE = { url: text(["link", "href"]), publisher: text(["site", "outlet", "organization"]), kind: text(["sourceType", "type"]), published: text(["publishedAt", "publicationDate", "date"]) };

const Source = one(
  "Source",
  "One source, with what it supports and what it does not show. supports, missing, disputes: lists of texts.",
  { title: text(["headline", "name"], true), ...SITE, retrieved: text(["retrievedAt", "accessed", "fetchedAt"]), author: text(["by"]), quote: text(["excerpt", "snippet"]), supports: lines(["claims"]), missing: lines(["notEstablished", "doesNotShow", "gaps"]), disputes: lines(["contradicts", "conflicts"]) },
  (r, { id, within }) => {
    const kind = kindOf(r.kind);
    const said = linesOf(r.supports).length + linesOf(r.disputes).length > 0;
    return (
      <>
        <Head id={id} over={listed(...new Set([r.publisher, siteOf(r.url)]))} name={<Away to={r.url}>{r.title}</Away>} aside={kind ? <Pill tone={kind === "primary" ? "good" : undefined}>{/^(primary|secondary)$/.test(kind) ? `${capital(kind)} source` : capital(kind)}</Pill> : null} />
        {r.quote ? (
          <blockquote className="prg-a-quote">
            <bdi>{r.quote}</bdi>
          </blockquote>
        ) : null}
        <Lines name="Supports" of={r.supports} tone="good" />
        <Lines name="Disputes" of={r.disputes} tone="bad" />
        <Lines name="Does not show" of={r.missing} tone="warn" />
        {within(["supports", "disputes", "missing"]) ? <p className="prg-x-note">Part of what it shows is withheld.</p> : unread(r, "supports", "disputes", "missing") ? <p className="prg-x-note">Part of what it shows could not be read.</p> : said ? null : <p className="prg-x-note">Nothing is recorded about what it supports.</p>}
        <Facts of={[["By", r.author], ["Published", r.published && when(r.published).text], ["Read", r.retrieved && when(r.retrieved).text]]} />
      </>
    );
  },
);

const Citations = many(
  "Citations",
  "The sources of an answer as a short numbered list. It counts how many sites they come from.",
  { title: text(["headline", "name", "source"], true), ...SITE },
  (rows, { title, id, hides, whole }) => {
    const sites = rows.map((r) => siteOf(r.url));
    const from = new Set(sites).size;
    // One left out may come from anywhere.
    const known = whole && rows.length > 1 && !hides(["url"]) && sites.every((x) => x !== undefined);
    const kinds = rows.map((r) => kindOf(r.kind));
    const primary = kinds.filter((k) => k === "primary").length;
    return (
      <>
        <Head id={id} name={title ?? "Sources"} under={listed(plural(rows.length, "source"), known && (from === 1 ? "all from one site" : `from ${plural(from, "site")}`), !hides(["kind"]) && primary > 0 && `${primary} primary`)} />
        <ol className="prg-a-cites">
          {rows.map((r, i) => (
            <li key={i}>
              <span>
                <Away to={r.url}>
                  <bdi>{r.title}</bdi>
                </Away>
                <small>{listed(sites[i] ?? r.publisher, kinds[i], r.published && when(r.published).text)}</small>
              </span>
            </li>
          ))}
        </ol>
      </>
    );
  },
);

const PROOF = { source: text(["title", "name", "publisher"], true), stance: text(["relation", "position"]), note: text(["says", "quote", "detail"]), url: text(["link"]) };
type Stance = "for" | "against" | "unclear";
const stanceOf = (s = ""): Stance => (/^(support(s|ed|ing|ive)?|for|agree(s|d|ing)?|confirm(s|ed|ing)?)$/.test(plainly(s)) ? "for" : /^(disput(e|es|ed|ing)|against|contradict(s|ed|ing|ory)?|refut(e|es|ed|ing)|disagree(s|d|ing)?|oppos(e|es|ed|ing)|reject(s|ed|ing)?|den(y|ies|ied|ying)|rebut(s|ted|ting)?)$/.test(plainly(s)) ? "against" : "unclear");
const SAYS: { readonly [K in Stance]: string } = { for: "Supports", against: "Disputes", unclear: "Unclear" };

/** Sources shown for a claim before the rest folds away. */
const FEW = 4;

const Evidence = many(
  "Evidence",
  "Claims, each beside the sources for and against it. It says which claims rest on one source, are disputed or have none. evidence: {source, stance: supports or disputes, note}.",
  { claim: text(["statement", "finding"], true), evidence: list(["sources", "support"], true, PROOF) },
  (rows, { title, id, read, hides, whole: every }) => {
    const all = rows.map((r) => {
      const proof = r.evidence!.map((e) => read(e, PROOF)).flatMap((e) => (e.source === undefined ? [] : [{ source: e.source, note: e.note, url: e.url, stance: stanceOf(e.stance) }]));
      // Two lines from one source are one source, and so is one page under two names.
      const [good, bad, open] = (["for", "against", "unclear"] as const).map((s) => {
        const seen = new Set<string>();
        return proof.filter((e) => e.stance === s).filter((e) => {
          const names = [e.source, e.url].filter((x) => x !== undefined);
          const fresh = !names.some((x) => seen.has(x));
          names.forEach((x) => seen.add(x));
          return fresh;
        }).length;
      }) as [number, number, number];
      const says = bad > 0 ? (good > 0 ? "Disputed" : "Only disputed") : good > 0 && open > 0 ? `${good} for, ${open} unclear` : good > 1 ? `${good} sources agree` : good === 1 ? "One source" : proof.length > 0 ? "Unclear" : "No evidence";
      return { claim: r.claim!, proof, lost: r.evidence!.length - proof.length, says, unsure: good > 0 && open > 0, tone: bad > 0 ? ("bad" as const) : good > 1 && open === 0 ? ("good" as const) : ("warn" as const) };
    });
    const hidden = hides(["evidence"]) || hides(["stance", "source"], PROOF);
    const whole = every && !hidden && all.every((x) => x.lost === 0);
    const proofs = (some: (typeof all)[number]["proof"]) => (
      <ul>
        {some.map((e, n) => (
          <li key={n} data-stance={hidden ? undefined : e.stance}>
            <span>{hidden ? "" : SAYS[e.stance]}</span>
            <span>
              <Away to={e.url}>
                <bdi>{e.source}</bdi>
              </Away>
              {e.note ? <small>{e.note}</small> : null}
            </span>
          </li>
        ))}
      </ul>
    );
    const weak = all.filter((x) => x.tone !== "good").length;
    return (
      <>
        <Head id={id} name={title ?? "Claims and evidence"} under={hidden ? "Part of the evidence is withheld, so it is not weighed" : !whole ? undefined : weak === 0 ? "Each claim has two sources or more" : all.some((x) => x.unsure) ? `${all.length - weak} of ${plural(all.length, "claim")} ${all.length - weak === 1 ? "has" : "have"} two sources or more, and none unclear or against` : `${weak} of ${plural(all.length, "claim")} ${weak === 1 ? "is" : "are"} disputed or ${weak === 1 ? "has" : "have"} fewer than two sources behind ${weak === 1 ? "it" : "them"}`} />
        <ol className="prg-a-claims">
          {all.map((x, i) => (
            <li key={i}>
              <div>
                <h4>
                  <bdi>{x.claim}</bdi>
                </h4>
                {/* Two sources that agree are there to read in the rows; a pill is kept for what needs a second look. */}
                {hidden || x.lost > 0 ? null : x.tone === "good" ? <span className="prg-sr">{x.says}</span> : <Pill tone={x.tone}>{x.says}</Pill>}
              </div>
              {x.proof.length > 0 ? proofs(x.proof.slice(0, FEW)) : null}
              {x.proof.length > FEW ? <More says={listed(`${x.proof.length - FEW} more`, !hidden && x.proof.slice(FEW).some((e) => e.stance === "against") && "some dispute it")}>{proofs(x.proof.slice(FEW))}</More> : null}
              <Dropped count={x.lost} what="source" />
            </li>
          ))}
        </ol>
      </>
    );
  },
);

const FINDING = { text: text(["claim", "finding", "statement"], true), sources: any(["citations", "evidence", "source", "citation"]) };
const REF = { id: text(["key"]), title: text(["headline", "name", "source"]), ...SITE };

const Brief = one(
  "Brief",
  "A finished piece of research: the question, the answer, each finding with its sources, and what is still open. It says which findings have no source. findings: {text, sources: ids or titles from the list of sources}. sources: {id, title, url}.",
  { question: text(["topic", "title"], true), answer: text(["conclusion", "summary"]), findings: list(["claims", "points"], true, FINDING), sources: list(["references", "citations"], false, REF), open: lines(["openQuestions", "unknowns", "gaps"]), updated: text(["updatedAt", "finished", "date"]) },
  (r, { id, read, hides, within }) => {
    const refs = (r.sources ?? []).map((x) => read(typeof x === "string" ? { id: x, title: x } : x, REF)).flatMap((x) => {
      const title = x.title ?? x.url ?? x.id;
      return title === undefined ? [] : [{ ...x, title }];
    });
    const unlisted = unread(r, "sources") || refs.length < (r.sources?.length ?? 0);
    const findings = r.findings!.map((f) => read(typeof f === "string" ? { text: f } : f, FINDING)).filter((f) => f.text !== undefined);
    const at = (v: unknown) => {
      const names = (isRecord(v) ? [v["id"], v["url"], v["title"]] : [v]).filter((x) => x !== undefined && x !== null).map(String);
      // An id first: one source may be called what another is numbered.
      for (const k of ["id", "url", "title"] as const) {
        const i = refs.findIndex((x) => x[k] !== undefined && names.includes(x[k]));
        if (i >= 0) return i;
      }
      return -1;
    };
    const cited = findings.map((f) => [...new Set((Array.isArray(f.sources) ? (f.sources as readonly unknown[]) : f.sources === undefined ? [] : [f.sources]).map(at))]);
    const lost = cited.filter((c) => c.includes(-1)).length;
    const bare = cited.filter((c) => c.length === 0).length;
    const hidden = hides(["sources"]) || hides(["sources"], FINDING) || hides(["id", "title", "url"], REF);
    return (
      <>
        <Head id={id} over={r.updated && when(r.updated).text} name={r.question} under={listed(plural(findings.length, "finding"), refs.length > 0 && plural(refs.length, "source"), !hidden && bare > 0 && `${bare} without a source`)} />
        {r.answer ? (
          <p className="prg-a-answer">
            <bdi>{r.answer}</bdi>
          </p>
        ) : within(["answer"]) ? (
          <p className="prg-x-note">The answer is withheld.</p>
        ) : unread(r, "answer") ? (
          <p className="prg-x-note">The answer could not be read.</p>
        ) : null}
        <ol className="prg-a-findings">
          {findings.map((f, i) => (
            <li key={i}>
              {/* The last word goes with the numbers after it, so that one never begins a line alone. */}
              <bdi>
                {f.text!.replace(/\S+\s*$/, "")}
                <span className="prg-a-tail">
                  {/\S+\s*$/.exec(f.text!)?.[0]}
                  {cited[i]!.filter((n) => n >= 0).map((n) => (
                    <span key={n} className="prg-a-ref">
                      <span className="prg-sr">{` source ${n + 1}, ${refs[n]!.title}`}</span>
                      <span aria-hidden="true">{n + 1}</span>
                    </span>
                  ))}
                </span>
              </bdi>
              {!hidden && cited[i]!.length === 0 ? <em>No source</em> : null}
            </li>
          ))}
        </ol>
        <Dropped count={r.findings!.length - findings.length} what="finding" />
        {hidden ? <p className="prg-x-note">Some sources are withheld.</p> : unlisted ? <p className="prg-x-note">Some sources could not be read.</p> : lost > 0 ? <p className="prg-x-note">{`${plural(lost, "finding")} ${lost === 1 ? "names" : "name"} a source that is not in the list.`}</p> : null}
        <Lines name="Still open" of={r.open} tone="warn" />
        {within(["open"]) ? <p className="prg-x-note">Part of what is still open is withheld.</p> : unread(r, "open") ? <p className="prg-x-note">What is still open could not be read.</p> : null}
        {refs.length > 0 ? (
          <div className="prg-a-lines">
            <h4>Sources</h4>
            <ol className="prg-a-cites">
              {refs.map((x, i) => (
                <li key={i}>
                  <span>
                    <Away to={x.url}>
                      <bdi>{x.title}</bdi>
                    </Away>
                    <small>{siteOf(x.url) ?? x.publisher}</small>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
        {refs.length > 8 ? <Quiet>{plural(refs.length, "source")}</Quiet> : null}
      </>
    );
  },
);

export const researchPack = pack("Research", "Sources, what they support, and what is still open.", { Source, Citations, Evidence, Brief });
