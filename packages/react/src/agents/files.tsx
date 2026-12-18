"use client";
/** What an agent made. */
import { formatNumber } from "../catalog/format.js";
import { Dropped, Facts, Head, list, num, Pill, text } from "../packs/card.js";
import { plural } from "../sets/shared.js";
import { Away, listed, More, one, pack, when } from "./shared.js";

const VERSION = { version: text(["name", "number"], true), at: text(["date", "createdAt", "updated"]), by: text(["author"]), note: text(["message", "summary"]) };
/** In thousands, as most file managers count. */
const sizeOf = (bytes: number) => {
  const step = bytes < 1000 ? 0 : bytes < 999_950 ? 1 : bytes < 999_950_000 ? 2 : 3;
  const n = bytes / 1000 ** step;
  return `${formatNumber(step === 0 || n >= 100 ? Math.round(n) : Math.round(n * 10) / 10)} ${["bytes", "KB", "MB", "GB"][step]}`;
};

const Artifact = one(
  "Artifact",
  "A file an agent made or used: what it is, how large, who changed it last, and its versions. versions: {version, at, by, note}.",
  { name: text(["filename", "file", "title"], true), kind: text(["fileType", "format"]), bytes: num(["sizeBytes", "size_bytes", "fileSize"]), pages: num(["pageCount"]), version: text(["revision"]), by: text(["author", "createdBy"]), updated: text(["updatedAt", "modified", "modifiedAt"]), summary: text(["description"]), url: text(["link", "href"]), versions: list(["revisions", "history"], false, VERSION) },
  (r, { id, read }) => {
    const ending = /\.([a-z0-9]{1,5})$/i.exec(r.name!)?.[1];
    const versions = (r.versions ?? []).map((v) => read(v, VERSION)).filter((v) => v.version !== undefined);
    const version = r.version && (/^\d/.test(r.version) ? `Version ${r.version}` : r.version);
    return (
      <>
        <div className="prg-a-file">
          <span className="prg-a-sheet" aria-hidden="true">
            {ending?.toUpperCase()}
          </span>
          <Head id={id} name={<Away to={r.url}>{r.name}</Away>} under={listed(r.kind, r.bytes !== undefined && r.bytes >= 0 && sizeOf(r.bytes), r.pages !== undefined && plural(r.pages, "page"))} aside={r.version && versions.length === 0 ? <Pill>{version}</Pill> : null} />
        </div>
        {r.summary ? <p>{r.summary}</p> : null}
        <Facts of={[["By", r.by], ["Changed", r.updated && when(r.updated).text]]} />
        {versions.length > 0 ? (
          // With the history there, which one this is goes on the line that opens it, not in a second pill.
          <More says={version ? `${version}, ${plural(versions.length, "version")} in all` : plural(versions.length, "version")}>
            <ol className="prg-a-versions">
              {versions.map((v, i) => (
                <li key={i}>
                  <bdi>{v.version}</bdi>
                  <small>{listed(v.at && when(v.at).text, v.by, v.note)}</small>
                </li>
              ))}
            </ol>
          </More>
        ) : null}
        <Dropped count={(r.versions?.length ?? 0) - versions.length} what="version" />
      </>
    );
  },
);

export const filePack = pack("Files", "What an agent made or used.", { Artifact });
