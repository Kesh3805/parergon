/**
 * The workspace: artifacts kept beside the conversation (ADR-043).
 *
 * In a chat, a chart scrolls away with the turn that made it. Inside a `ParergonWorkspace` every
 * artifact that has arrived can be pinned to the dock, which keeps a copy of that revision under the
 * same identity and lineage, and opened in the drawer beside the conversation: Explore draws it with
 * room, Data & lineage says where its figures came from, Compare sets two pinned artifacts side by side.
 * A pin says whether it is still current, a snapshot of an earlier revision, or historical.
 *
 * The drawer is part of the layout, so the conversation narrows rather than being covered, and it is
 * sized by the browser's own layout (charts inside fit with their ResizeObserver); no transition has
 * to finish for its size to be right. On a narrow screen it is a sheet from the bottom.
 */
import {
  emptyDock,
  freshness,
  pinArtifact,
  pinKey,
  unpin,
  type Artifact,
  type Dock,
  type Freshness,
  type Pin,
} from "@parergon/core/runs";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ParergonMessage } from "../message.js";
import { useParergon } from "../provider.js";

/** The provider's theme and brand, on parts of the workspace drawn outside any message. */
function useScope(className: string) {
  const { theme, brandStyle, brandName, motion } = useParergon();
  return { className: `prg-message ${className}`, "data-parergon-theme": theme, "data-parergon-brand": brandName, "data-prg-motion": motion, style: brandStyle };
}

interface Live {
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

interface WorkspaceValue {
  readonly promote?: { readonly label: string; readonly run: (record: ArtifactRecord) => void } | undefined;
  readonly dock: Dock;
  readonly live: ReadonlyMap<string, Live>;
  readonly open: string | null;
  see(runId: string, artifact: Artifact, history: boolean): () => void;
  pin(runId: string, artifact: Artifact): void;
  unpin(key: string): void;
  show(key: string, from?: HTMLElement | null): void;
}

const WorkspaceContext = createContext<WorkspaceValue | undefined>(undefined);

/** The workspace around a place, if there is one: outside a workspace an artifact is only drawn. */
export const useWorkspace = (): WorkspaceValue | undefined => useContext(WorkspaceContext);

export interface ParergonWorkspaceProps {
  readonly children: ReactNode;
  /** The dock, when the host keeps it (to store it with `serializeDock`). Otherwise it is kept here. */
  readonly dock?: Dock;
  readonly defaultDock?: Dock;
  readonly onDockChange?: (dock: Dock) => void;
  /** The host's clock, for when a pin was made. */
  readonly now?: () => Date;
  /** The drawer's width to start with, in CSS pixels. The reader can change it. */
  readonly drawerWidth?: number;
  /** Shown above the dock's pins; default "Pinned". */
  readonly label?: string;
  /**
   * What promoting means in your app (adding to a report, a dashboard, a case). With it, the drawer
   * has a button named by `promoteLabel` that hands you the artifact; without it, there is none.
   */
  readonly onPromote?: (record: ArtifactRecord) => void;
  /** Default "Promote". Name it for what it does: "Add to report". */
  readonly promoteLabel?: string;
}

const MIN_W = 320;
const MAX_W = 760;
/** The conversation keeps at least this much beside an open drawer. */
const MAIN_MIN = 420;
const clampW = (w: number) => Math.round(Math.min(MAX_W, Math.max(MIN_W, w)));

export function ParergonWorkspace({ children, dock: given, defaultDock, onDockChange, now = () => new Date(), drawerWidth = 440, label = "Pinned", onPromote, promoteLabel = "Promote" }: ParergonWorkspaceProps): ReactNode {
  const [own, setOwn] = useState<Dock>(defaultDock ?? emptyDock());
  const dock = given ?? own;
  const dockRef = useRef(dock);
  dockRef.current = dock;
  const change = useCallback(
    (next: Dock) => {
      if (next === dockRef.current) return;
      dockRef.current = next;
      if (!given) setOwn(next);
      onDockChange?.(next);
    },
    [given, onDockChange],
  );
  const [live, setLive] = useState<ReadonlyMap<string, Live>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const clock = useRef(now);
  clock.current = now;

  // Stable, so a place's effect runs when its artifact changes, not whenever any other place's does.
  const see = useCallback((runId: string, artifact: Artifact, history: boolean) => {
    const key = pinKey(runId, artifact.id);
    setLive((m) => {
      const was = m.get(key);
      if (was && was.artifact === artifact && was.history === history) return m;
      return new Map(m).set(key, { runId, artifact, history });
    });
    return () =>
      setLive((m) => {
        if (m.get(key)?.artifact !== artifact) return m;
        const next = new Map(m);
        next.delete(key);
        return next;
      });
  }, []);

  const value = useMemo<WorkspaceValue>(
    () => ({
      dock,
      live,
      open,
      promote: onPromote ? { label: promoteLabel, run: onPromote } : undefined,
      see,
      pin: (runId, artifact) => change(pinArtifact(dockRef.current, runId, artifact, clock.current().toISOString())),
      unpin: (key) => change(unpin(dockRef.current, key)),
      show(key, from) {
        opener.current = from ?? null;
        setOpen(key);
      },
    }),
    [dock, live, open, change, see, onPromote, promoteLabel],
  );

  const close = useCallback(() => {
    setOpen(null);
    // Back where the reader was, as a dialog returns focus; the opener may be gone, then nowhere.
    const back = opener.current;
    opener.current = null;
    if (back?.isConnected) back.focus();
  }, []);
  // A pinned artifact that is unpinned while open, and was never live, has nothing left to show.
  const subject = open ? subjectOf(open, dock, live) : undefined;
  useEffect(() => {
    if (open && !subject) setOpen(null);
  }, [open, subject]);

  const [width, setWidth] = useState(() => clampW(drawerWidth));
  // Beside the conversation only while the conversation keeps a readable width; otherwise a sheet.
  // Measured on the workspace itself, so it is right inside a narrow column on a wide screen too.
  const root = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(Infinity);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setRoom(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const narrow = room < MAIN_MIN + width + 20;
  return (
    <WorkspaceContext.Provider value={value}>
      <div ref={root} className="prg-ws" data-drawer={subject ? "open" : undefined} data-narrow={narrow ? "" : undefined} style={{ "--prg-drawer-w": `${width}px` } as never}>
        <div className="prg-ws-main">
          <ParergonDock label={label} />
          {children}
        </div>
        {subject ? <Drawer key={open!} subject={subject} width={width} onWidth={setWidth} onClose={close} /> : null}
      </div>
    </WorkspaceContext.Provider>
  );
}

interface Subject {
  readonly key: string;
  readonly pin?: Pin;
  readonly live?: Live;
}

function subjectOf(key: string, dock: Dock, live: ReadonlyMap<string, Live>): Subject | undefined {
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
const liveOf = (l: Live | undefined) => (l && !l.history ? l.artifact : undefined);

const kindOf = (a: { kind?: string | undefined }) => a.kind ?? "artifact";
const titleOf = (a: { title?: string | undefined; kind?: string | undefined }) => a.title ?? `Untitled ${kindOf(a)}`;

/** The pins, beside the conversation: one press opens one in the drawer. */
function ParergonDock({ label = "Pinned" }: { readonly label?: string }): ReactNode {
  const ws = useWorkspace();
  if (!ws) return null;
  const { dock, live, open } = ws;
  const scope = useScope("prg-dock");
  if (!dock.pins.length) return null;
  return (
    <nav {...scope} aria-label={label}>
      <ul>
        {dock.pins.map((pin) => {
          const f = freshness(pin, liveOf(live.get(pin.key)));
          return (
            <li key={pin.key} data-freshness={f.kind}>
              <button type="button" className="prg-dock-open" aria-current={open === pin.key ? "true" : undefined} onClick={(e) => ws.show(pin.key, e.currentTarget)}>
                <span className="prg-dock-title">{titleOf(pin)}</span>
                <span className="prg-dock-fresh">
                  <i aria-hidden="true" />
                  {freshnessText(f, pin)}
                </span>
              </button>
              <button type="button" className="prg-dock-unpin" aria-label={`Unpin ${titleOf(pin)}`} onClick={() => ws.unpin(pin.key)}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4.5 4.5l7 7m0-7l-7 7" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Pin and Open, on an artifact that has arrived, inside a workspace. */
export function PlaceActions({ runId, artifact, history = false }: { readonly runId: string; readonly artifact: Artifact; readonly history?: boolean | undefined }): ReactNode {
  const ws = useWorkspace();
  const see = ws?.see;
  useEffect(() => see?.(runId, artifact, history), [see, runId, artifact, history]);
  if (!ws || artifact.state !== "hydrated") return null;
  const key = pinKey(runId, artifact.id);
  const pin = ws.dock.pins.find((p) => p.key === key);
  const behind = pin && pin.revision < (artifact.revision ?? 0);
  const name = titleOf(artifact);
  return (
    <div className="prg-place-acts">
      <button type="button" aria-pressed={pin ? true : false} aria-label={pin ? (behind ? `Update the pinned ${name}` : `Unpin ${name}`) : `Pin ${name}`} onClick={() => (pin && !behind ? ws.unpin(key) : ws.pin(runId, artifact))}>
        {pin ? (behind ? "Update pin" : "Pinned") : "Pin"}
      </button>
      <button type="button" aria-label={`Open ${name}`} aria-expanded={ws.open === key} onClick={(e) => ws.show(key, e.currentTarget)}>
        Open
      </button>
    </div>
  );
}

type Tab = "explore" | "data" | "compare";
const TABS: readonly { id: Tab; label: string }[] = [
  { id: "explore", label: "Explore" },
  { id: "data", label: "Data & lineage" },
  { id: "compare", label: "Compare" },
];

interface Shown {
  readonly key: string;
  readonly runId: string;
  readonly artifactId: string;
  readonly kind?: string | undefined;
  readonly title?: string | undefined;
  readonly revision: number;
  readonly surface: NonNullable<Artifact["surface"]>;
  readonly data: unknown;
  readonly lineage?: Artifact["lineage"];
}

/** The live artifact when the run still shows it, else the pinned copy: the newest the reader can see. */
function shownOf(s: Subject): Shown {
  if (s.live) {
    const a = s.live.artifact;
    return { key: s.key, runId: s.live.runId, artifactId: a.id, kind: a.kind, title: a.title, revision: a.revision ?? 0, surface: a.surface!, data: a.data ?? null, lineage: a.lineage };
  }
  const p = s.pin!;
  return { key: p.key, runId: p.runId, artifactId: p.artifactId, kind: p.kind, title: p.title, revision: p.revision, surface: p.surface, data: p.data, lineage: p.lineage };
}

function Artwork({ shown }: { readonly shown: Shown }) {
  return (
    <ParergonMessage
      key={`${shown.key}:${shown.revision}`}
      message={{ id: `drawer-${shown.key.replace(/[^\w-]/g, "-")}`, status: "complete", parts: [{ type: "surface", id: shown.surface.id, surface: shown.surface }] } as never}
      data={shown.data as never}
      mode="planned"
    />
  );
}

function Drawer({ subject, width, onWidth, onClose }: { readonly subject: Subject; readonly width: number; readonly onWidth: (w: number) => void; readonly onClose: () => void }) {
  const ws = useWorkspace()!;
  const id = useId();
  const [tab, setTab] = useState<Tab>("explore");
  const heading = useRef<HTMLHeadingElement>(null);
  // Focus moves to the drawer when it opens, so a keyboard reader is where the new content is.
  useEffect(() => heading.current?.focus(), []);
  const scope = useScope("prg-ws-drawer");
  const shown = shownOf(subject);
  const f = subject.pin ? freshness(subject.pin, liveOf(subject.live)) : undefined;
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -i, End: TABS.length - 1 - i }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (i + step + TABS.length) % TABS.length;
    setTab(TABS[next]!.id);
    tabs.current[next]?.focus();
  };

  // The edge is a separator: drag it, or use the arrow keys, to give the drawer more or less room.
  const drag = useRef<{ x: number; w: number } | null>(null);
  const rtl = () => typeof document !== "undefined" && getComputedStyle(heading.current ?? document.body).direction === "rtl";
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, w: width };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    onWidth(clampW(drag.current.w + (rtl() ? dx : -dx)));
  };
  const up = () => {
    drag.current = null;
  };
  const edgeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const grow = rtl() ? "ArrowRight" : "ArrowLeft";
    const shrink = rtl() ? "ArrowLeft" : "ArrowRight";
    const next = e.key === grow ? width + 24 : e.key === shrink ? width - 24 : e.key === "Home" ? MIN_W : e.key === "End" ? MAX_W : undefined;
    if (next === undefined) return;
    e.preventDefault();
    onWidth(clampW(next));
  };

  return (
    <aside
      {...scope}
      aria-labelledby={`${id}-h`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div className="prg-ws-edge" role="separator" aria-orientation="vertical" aria-label="Drawer width" aria-valuemin={MIN_W} aria-valuemax={MAX_W} aria-valuenow={width} tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={edgeKey} />
      <header className="prg-ws-head">
        <div className="prg-ws-name">
          <h2 id={`${id}-h`} ref={heading} tabIndex={-1}>
            {titleOf(shown)}
          </h2>
          <p>
            <span className="prg-ws-kind">{kindOf(shown)}</span>
            {subject.pin && f ? (
              <span className="prg-ws-fresh" data-freshness={f.kind}>
                <i aria-hidden="true" />
                {freshnessText(f, subject.pin)}
              </span>
            ) : null}
          </p>
        </div>
        <div className="prg-ws-acts">
          {ws.promote ? (
            <button type="button" onClick={() => ws.promote!.run(shown)}>
              {ws.promote.label}
            </button>
          ) : null}
          {subject.live ? (
            <button type="button" aria-pressed={subject.pin && f?.kind !== "stale" ? true : false} onClick={() => (subject.pin && f?.kind !== "stale" ? ws.unpin(subject.key) : ws.pin(subject.live!.runId, subject.live!.artifact))}>
              {subject.pin ? (f?.kind === "stale" ? "Update pin" : "Pinned") : "Pin"}
            </button>
          ) : null}
          <button type="button" className="prg-ws-close" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4.5 4.5l7 7m0-7l-7 7" />
            </svg>
          </button>
        </div>
      </header>
      <div className="prg-ws-tabs" role="tablist" aria-label="Drawer" onKeyDown={onTabKey}>
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-t-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${id}-p`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="prg-ws-body" role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t-${tab}`} tabIndex={0}>
        {tab === "explore" ? (
          <>
            {subject.pin && subject.live && f?.kind === "stale" ? <p className="prg-ws-note">The conversation has a newer revision; this is it. The pin still holds revision {subject.pin.revision}.</p> : null}
            <Artwork shown={shown} />
          </>
        ) : tab === "data" ? (
          <DataLineage shown={shown} pin={subject.pin} />
        ) : (
          <Compare subject={subject} shown={shown} />
        )}
      </div>
    </aside>
  );
}

const DATA_CHARS = 20_000;

/** Saves the export as a file, from the page, with nothing sent anywhere. */
function download(shown: Shown) {
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return;
  const url = URL.createObjectURL(new Blob([exportArtifact(shown)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(shown.title ?? shown.artifactId).replace(/[^\w.-]+/g, "-").toLowerCase()}-r${shown.revision}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function DataLineage({ shown, pin }: { readonly shown: Shown; readonly pin?: Pin | undefined }) {
  const l = shown.lineage;
  const json = useMemo(() => JSON.stringify(shown.data, null, 2) ?? "null", [shown.data]);
  const rows: [string, ReactNode][] = [];
  if (l) {
    rows.push(["Source", l.source]);
    if (l.asOf) rows.push(["As of", when(l.asOf)]);
    if (l.rowCount !== undefined) rows.push(["Rows", l.rowCount.toLocaleString("en-US")]);
    if (l.revision) rows.push(["Data revision", l.revision]);
  }
  rows.push(["Artifact revision", String(shown.revision)]);
  if (pin) rows.push(["Pinned", when(pin.pinnedAt)]);
  return (
    <div className="prg-ws-data">
      {l ? null : <p className="prg-ws-note">The host did not say where these figures came from.</p>}
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {l?.query ? (
        <section>
          <h3>Query</h3>
          <p className="prg-ws-quiet">As the host described it. It is shown, never run.</p>
          <pre>
            <code>{l.query}</code>
          </pre>
        </section>
      ) : null}
      <section>
        <div className="prg-ws-row">
          <h3>Data</h3>
          <button type="button" className="prg-ws-export" onClick={() => download(shown)}>
            Download JSON
          </button>
        </div>
        <pre className="prg-ws-json">
          <code>{json.length > DATA_CHARS ? `${json.slice(0, DATA_CHARS)}\n…` : json}</code>
        </pre>
        {json.length > DATA_CHARS ? <p className="prg-ws-quiet">The first {DATA_CHARS.toLocaleString("en-US")} characters of {json.length.toLocaleString("en-US")}.</p> : null}
      </section>
    </div>
  );
}

/** Two artifacts side by side, each with its own lineage; what differs about where they came from is said. */
function Compare({ subject, shown }: { readonly subject: Subject; readonly shown: Shown }) {
  const ws = useWorkspace()!;
  const others = ws.dock.pins.filter((p) => p.key !== subject.key || (subject.live && p.revision !== shown.revision));
  const [with_, setWith] = useState<string | null>(others[0]?.key ?? null);
  const other = others.find((p) => p.key === with_) ?? others[0];
  if (!other) return <p className="prg-ws-note">Pin another artifact, or an earlier revision of this one, to compare it here.</p>;
  const a = shown.lineage;
  const b = other.lineage;
  const notes: string[] = [];
  if (other.key === subject.key) notes.push(`The same artifact: revision ${shown.revision} beside the pinned revision ${other.revision}.`);
  if (a && b && a.source !== b.source) notes.push(`From different sources: ${a.source} and ${b.source}.`);
  if (a?.asOf && b?.asOf && a.asOf !== b.asOf) notes.push(`Read at different times: ${when(a.asOf)} and ${when(b.asOf)}.`);
  if (!a || !b) notes.push("One of them does not say where its figures came from.");
  return (
    <div className="prg-ws-compare">
      {others.length > 1 ? (
        <div className="prg-ws-pick" role="group" aria-label="Compare with">
          {others.map((p) => (
            <button key={`${p.key}:${p.revision}`} type="button" aria-pressed={p === other} onClick={() => setWith(p.key)}>
              {titleOf(p)}
            </button>
          ))}
        </div>
      ) : null}
      {notes.length ? (
        <ul className="prg-ws-notes">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      <div className="prg-ws-pair">
        <figure>
          <figcaption>{titleOf(shown)}</figcaption>
          <Artwork shown={shown} />
        </figure>
        <figure>
          <figcaption>{titleOf(other)}</figcaption>
          <Artwork shown={{ key: `${other.key}@${other.revision}`, runId: other.runId, artifactId: other.artifactId, kind: other.kind, title: other.title, revision: other.revision, surface: other.surface, data: other.data, lineage: other.lineage }} />
        </figure>
      </div>
    </div>
  );
}
