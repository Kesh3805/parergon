/** The workspace's own rules and words (ADR-043): what is open, how fresh a pin is, where figures came from and how two artifacts differ. */
import { freshness, type Artifact, type Dock, type Freshness, type Pin } from "./index.js";

/** An artifact a run on the page shows now. */
export interface LiveArtifact {
  readonly runId: string;
  readonly artifact: Artifact;
  /** Drawn from a restored run: it can be opened, but a pin of it is historical, not current. */
  readonly history: boolean;
}

/** What the host receives when the reader promotes an artifact: this revision, with its lineage. */
export interface ArtifactRecord {
  readonly key: string;
  readonly runId: string;
  readonly artifactId: string;
  readonly revision: number;
  readonly kind?: string | undefined;
  readonly title?: string | undefined;
  readonly surface: NonNullable<Artifact["surface"]>;
  readonly data: unknown;
  readonly lineage?: Artifact["lineage"];
}

/**
 * The file an export gives the reader: the artifact as data, never a picture of it, so the figures
 * stay figures and the lineage goes with them.
 */
export function exportArtifact(record: ArtifactRecord): string {
  const { key: _, ...rest } = record;
  return JSON.stringify({ parergon: "artifact", v: 1, ...rest }, null, 2);
}

export const DRAWER_MIN = 320;
export const DRAWER_MAX = 760;
/** The conversation keeps at least this much beside an open drawer. */
export const MAIN_MIN = 420;
export const drawerWidth = (w: number) => Math.round(Math.min(DRAWER_MAX, Math.max(DRAWER_MIN, w)));

/** What the drawer is about: a pin, the live artifact, or both. */
export interface Subject {
  readonly key: string;
  readonly pin?: Pin;
  readonly live?: LiveArtifact;
}

export function subjectOf(key: string, dock: Dock, live: ReadonlyMap<string, LiveArtifact>): Subject | undefined {
  const pin = dock.pins.find((p) => p.key === key);
  const l = live.get(key);
  const shown = l && l.artifact.state === "hydrated" ? l : undefined;
  return pin || shown ? { key, ...(pin ? { pin } : {}), ...(shown ? { live: shown } : {}) } : undefined;
}

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

/** What a pin is, in a few words a reader can trust. */
export function freshnessText(f: Freshness, pin: Pin): string {
  if (f.kind === "current") return "Current";
  if (f.kind === "stale") return `Revision ${pin.revision}; ${f.latest} is newer`;
  return pin.lineage?.asOf ? `As of ${when(pin.lineage.asOf)}` : `Pinned ${when(pin.pinnedAt)}`;
}

/** What freshness compares a pin with: only a run that is still going on, never a restored one. */
export const liveOf = (l: LiveArtifact | undefined) => (l && !l.history ? l.artifact : undefined);

export const kindOf = (a: { kind?: string | undefined }) => a.kind ?? "artifact";
export const titleOf = (a: { title?: string | undefined; kind?: string | undefined }) => a.title ?? `Untitled ${kindOf(a)}`;

/** The live artifact when the run still shows it, else the pinned copy: the newest the reader can see. */
export function shownOf(s: Subject): ArtifactRecord {
  if (s.live) {
    const a = s.live.artifact;
    return { key: s.key, runId: s.live.runId, artifactId: a.id, kind: a.kind, title: a.title, revision: a.revision ?? 0, surface: a.surface!, data: a.data ?? null, lineage: a.lineage };
  }
  const p = s.pin!;
  return { key: p.key, runId: p.runId, artifactId: p.artifactId, kind: p.kind, title: p.title, revision: p.revision, surface: p.surface, data: p.data, lineage: p.lineage };
}

/** A pin of another artifact, as the drawer would draw it. */
export const shownPin = (p: Pin): ArtifactRecord => ({ key: `${p.key}@${p.revision}`, runId: p.runId, artifactId: p.artifactId, kind: p.kind, title: p.title, revision: p.revision, surface: p.surface, data: p.data, lineage: p.lineage });
/** Whether a pin still says what the conversation says. */
export const pinFreshness = (pin: Pin, live: LiveArtifact | undefined): Freshness => freshness(pin, liveOf(live));

/** What is known of where an artifact's figures came from, a name and a value a line. */
export function lineageRows({ lineage: l, revision }: ArtifactRecord, pin: Pin | undefined): readonly (readonly [name: string, value: string])[] {
  return [
    ...(l ? [["Source", l.source] as const] : []),
    ...(l?.asOf ? [["As of", when(l.asOf)] as const] : []),
    ...(l?.rowCount !== undefined ? [["Rows", l.rowCount.toLocaleString("en-US")] as const] : []),
    ...(l?.revision ? [["Data revision", l.revision] as const] : []),
    ["Artifact revision", String(revision)],
    ...(pin ? [["Pinned", when(pin.pinnedAt)] as const] : []),
  ];
}

/** What differs about where two artifacts came from. */
export function compareNotes(shown: ArtifactRecord, other: Pin): readonly string[] {
  const [a, b] = [shown.lineage, other.lineage];
  return [
    ...(other.key === shown.key ? [`The same artifact: revision ${shown.revision} beside the pinned revision ${other.revision}.`] : []),
    ...(a && b && a.source !== b.source ? [`From different sources: ${a.source} and ${b.source}.`] : []),
    ...(a?.asOf && b?.asOf && a.asOf !== b.asOf ? [`Read at different times: ${when(a.asOf)} and ${when(b.asOf)}.`] : []),
    ...(!a || !b ? ["One of them does not say where its figures came from."] : []),
  ];
}

/** The name of the file an export is saved under. */
export const exportName = (r: ArtifactRecord): string => `${(r.title ?? r.artifactId).replace(/[^\w.-]+/g, "-").toLowerCase()}-r${r.revision}.json`;
