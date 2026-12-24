import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, forwardRef, inject, input, linkedSignal, model, output, signal, untracked, viewChild } from "@angular/core";
import { ParergonMessage, PrgScope } from "@parergon/angular";
import { compareNotes, drawerWidth, DRAWER_MAX, DRAWER_MIN, emptyDock, exportArtifact, exportName, freshnessText, kindOf, lineageRows, MAIN_MIN, pinArtifact, pinFreshness, pinKey, shownOf, shownPin, subjectOf, titleOf, unpin, type Artifact, type ArtifactRecord, type Dock, type LiveArtifact, type Pin, type Subject } from "@parergon/core/runs";
import { PRG_WORKSPACE, type PrgWorkspace } from "./workspace.js";

const DATA_CHARS = 20_000;
let drawers = 0;

/** An artifact of the drawer, drawn from its own copy of the data. */
@Component({
  selector: "prg-artwork",
  imports: [ParergonMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `@for (m of [message()]; track m.id) {<parergon-message [message]="m" [data]="shown().data" mode="planned" />}`,
})
export class PrgArtwork {
  readonly shown = input.required<ArtifactRecord>();
  protected readonly message = computed(() => {
    const { key, revision, surface } = this.shown();
    return { id: `drawer-${key.replace(/[^\w-]/g, "-")}-${revision}`, status: "complete", parts: [{ type: "surface", id: surface.id, surface }] };
  });
}

/** Where the figures came from, and the data itself. */
@Component({
  selector: "prg-lineage",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @let l = shown().lineage;
    <div class="prg-ws-data">
      @if (!l) { <p class="prg-ws-note">The host did not say where these figures came from.</p> }
      <dl>@for (row of rows(); track row[0]) { <div><dt>{{ row[0] }}</dt><dd>{{ row[1] }}</dd></div> }</dl>
      @if (l?.query; as query) {
        <section>
          <h3>Query</h3>
          <p class="prg-ws-quiet">As the host described it. It is shown, never run.</p>
          <pre><code>{{ query }}</code></pre>
        </section>
      }
      <section>
        <div class="prg-ws-row">
          <h3>Data</h3>
          <button type="button" class="prg-ws-export" (click)="download()">Download JSON</button>
        </div>
        <pre class="prg-ws-json"><code>{{ json().length > most ? json().slice(0, most) + "\\n…" : json() }}</code></pre>
        @if (json().length > most) { <p class="prg-ws-quiet">The first {{ count(most) }} characters of {{ count(json().length) }}.</p> }
      </section>
    </div>
  `,
})
export class PrgLineage {
  readonly shown = input.required<ArtifactRecord>();
  readonly pin = input<Pin>();
  protected readonly most = DATA_CHARS;
  protected readonly count = (n: number) => n.toLocaleString("en-US");
  protected readonly rows = computed(() => lineageRows(this.shown(), this.pin()));
  protected readonly json = computed(() => JSON.stringify(this.shown().data, null, 2) ?? "null");

  /** Saves the export as a file, from the page, with nothing sent anywhere. */
  protected download(): void {
    if (typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(new Blob([exportArtifact(this.shown())], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = exportName(this.shown());
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/** Two artifacts side by side, each with its own lineage; what differs about where they came from is said. */
@Component({
  selector: "prg-compare",
  imports: [PrgArtwork],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @if (other(); as o) {
      <div class="prg-ws-compare">
        @if (others().length > 1) {
          <div class="prg-ws-pick" role="group" aria-label="Compare with">
            @for (p of others(); track p.key + ":" + p.revision) { <button type="button" [attr.aria-pressed]="p === o" (click)="chosen.set(p.key)">{{ title(p) }}</button> }
          </div>
        }
        @if (notes().length) { <ul class="prg-ws-notes">@for (n of notes(); track n) { <li>{{ n }}</li> }</ul> }
        <div class="prg-ws-pair">
          <figure><figcaption>{{ title(shown()) }}</figcaption><prg-artwork [shown]="shown()" /></figure>
          <figure><figcaption>{{ title(o) }}</figcaption><prg-artwork [shown]="record()!" /></figure>
        </div>
      </div>
    } @else {
      <p class="prg-ws-note">Pin another artifact, or an earlier revision of this one, to compare it here.</p>
    }
  `,
})
export class PrgCompare {
  readonly subject = input.required<Subject>();
  readonly shown = input.required<ArtifactRecord>();
  private readonly ws = inject(PRG_WORKSPACE);
  protected readonly title = titleOf;
  protected readonly chosen = signal<string | undefined>(undefined);
  protected readonly others = computed(() => this.ws.dock().pins.filter((p) => p.key !== this.subject().key || (this.subject().live && p.revision !== this.shown().revision)));
  protected readonly other = computed(() => this.others().find((p) => p.key === this.chosen()) ?? this.others()[0]);
  protected readonly record = computed(() => (this.other() ? shownPin(this.other()!) : undefined));
  protected readonly notes = computed(() => (this.other() ? compareNotes(this.shown(), this.other()!) : []));
}

const TABS = [
  { id: "explore", label: "Explore" },
  { id: "data", label: "Data & lineage" },
  { id: "compare", label: "Compare" },
] as const;

/** One artifact with room: drawn, explained and compared. */
@Component({
  selector: "aside[prgDrawer]",
  imports: [PrgArtwork, PrgCompare, PrgLineage],
  hostDirectives: [PrgScope],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-ws-drawer", "[attr.aria-labelledby]": "uid + '-h'", "(keydown)": "escape($event)" },
  template: `
    @let s = subject();
    @let f = fresh();
    <div class="prg-ws-edge" role="separator" aria-orientation="vertical" aria-label="Drawer width" [attr.aria-valuemin]="min" [attr.aria-valuemax]="max" [attr.aria-valuenow]="width()" tabindex="0" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="drag = undefined" (pointercancel)="drag = undefined" (keydown)="edgeKey($event)"></div>
    <header class="prg-ws-head">
      <div class="prg-ws-name">
        <h2 #heading [id]="uid + '-h'" tabindex="-1">{{ title(shown()) }}</h2>
        <p><span class="prg-ws-kind">{{ kind(shown()) }}</span>@if (s.pin && f) {<span class="prg-ws-fresh" [attr.data-freshness]="f.kind"><i aria-hidden="true"></i>{{ freshText(f, s.pin) }}</span>}</p>
      </div>
      <div class="prg-ws-acts">
        @if (ws.onPromote(); as promote) { <button type="button" (click)="promote(shown())">{{ ws.promoteLabel() }}</button> }
        @if (s.live) { <button type="button" [attr.aria-pressed]="held()" (click)="toggle()">{{ s.pin ? (f?.kind === "stale" ? "Update pin" : "Pinned") : "Pin" }}</button> }
        <button type="button" class="prg-ws-close" aria-label="Close" (click)="ws.close()"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7m0-7l-7 7" /></svg></button>
      </div>
    </header>
    <div #tabs class="prg-ws-tabs" role="tablist" aria-label="Drawer" (keydown)="tabKey($event)">
      @for (t of list; track t.id) { <button type="button" role="tab" [id]="uid + '-t-' + t.id" [attr.aria-selected]="tab() === t.id" [attr.aria-controls]="uid + '-p'" [attr.tabindex]="tab() === t.id ? 0 : -1" (click)="tab.set(t.id)">{{ t.label }}</button> }
    </div>
    <div class="prg-ws-body" role="tabpanel" [id]="uid + '-p'" [attr.aria-labelledby]="uid + '-t-' + tab()" tabindex="0">
      @switch (tab()) {
        @case ("explore") {
          @if (s.pin && s.live && f?.kind === "stale") { <p class="prg-ws-note">The conversation has a newer revision; this is it. The pin still holds revision {{ s.pin.revision }}.</p> }
          <prg-artwork [shown]="shown()" />
        }
        @case ("data") { <prg-lineage [shown]="shown()" [pin]="s.pin" /> }
        @case ("compare") { <prg-compare [subject]="s" [shown]="shown()" /> }
      }
    </div>
  `,
})
export class PrgDrawer {
  readonly subject = input.required<Subject>({ alias: "prgDrawer" });
  readonly width = input.required<number>();
  readonly widthChange = output<number>();

  protected readonly ws = inject(PRG_WORKSPACE);
  protected readonly uid = `prg-drawer-${++drawers}`;
  protected readonly list = TABS;
  protected readonly min = DRAWER_MIN;
  protected readonly max = DRAWER_MAX;
  protected readonly title = titleOf;
  protected readonly kind = kindOf;
  protected readonly freshText = freshnessText;
  protected readonly tab = signal<(typeof TABS)[number]["id"]>("explore");
  protected drag: { readonly x: number; readonly w: number } | undefined;
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>("heading");
  private readonly tabs = viewChild.required<ElementRef<HTMLElement>>("tabs");
  protected readonly shown = computed(() => shownOf(this.subject()));
  protected readonly fresh = computed(() => (this.subject().pin ? pinFreshness(this.subject().pin!, this.subject().live) : undefined));
  /** Pinned, and as it is now. */
  protected readonly held = computed(() => this.subject().pin !== undefined && this.fresh()?.kind !== "stale");

  constructor() {
    // Focus moves to the drawer when it opens, so a keyboard reader is where the new content is.
    afterNextRender({ write: () => this.heading().nativeElement.focus() });
  }

  protected toggle(): void {
    const { key, live } = this.subject();
    if (this.held()) this.ws.unpin(key);
    else this.ws.pin(live!.runId, live!.artifact);
  }
  protected escape(e: KeyboardEvent): void {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    this.ws.close();
  }
  protected tabKey(e: KeyboardEvent): void {
    const i = TABS.findIndex((t) => t.id === this.tab());
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -i, End: TABS.length - 1 - i }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (i + step + TABS.length) % TABS.length;
    this.tab.set(TABS[next]!.id);
    (this.tabs().nativeElement.children[next] as HTMLElement).focus();
  }

  // The edge is a separator: drag it, or use the arrow keys, to give the drawer more or less room.
  private readonly rtl = () => getComputedStyle(this.heading().nativeElement).direction === "rtl";
  protected down(e: PointerEvent): void {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    this.drag = { x: e.clientX, w: this.width() };
  }
  protected move(e: PointerEvent): void {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    this.widthChange.emit(drawerWidth(this.drag.w + (this.rtl() ? dx : -dx)));
  }
  protected edgeKey(e: KeyboardEvent): void {
    const [grow, shrink] = this.rtl() ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];
    const next = e.key === grow ? this.width() + 24 : e.key === shrink ? this.width() - 24 : e.key === "Home" ? DRAWER_MIN : e.key === "End" ? DRAWER_MAX : undefined;
    if (next === undefined) return;
    e.preventDefault();
    this.widthChange.emit(drawerWidth(next));
  }
}

/**
 * The workspace: artifacts kept beside the conversation (ADR-043). Put the conversation inside it.
 * An artifact that has arrived can be pinned to the dock, which keeps a copy of that revision, and
 * opened in the drawer. The drawer is part of the layout, so the conversation narrows rather than
 * being covered; where there is no room for both it is a sheet from the bottom.
 */
@Component({
  selector: "parergon-workspace",
  imports: [PrgDrawer, PrgScope],
  providers: [{ provide: PRG_WORKSPACE, useExisting: forwardRef(() => ParergonWorkspace) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-ws", "[attr.data-drawer]": "subject() ? 'open' : null", "[attr.data-narrow]": "narrow() ? '' : null", "[style.--prg-drawer-w]": "width() + 'px'" },
  template: `
    <div class="prg-ws-main">
      @if (dock().pins.length) {
        <nav prgScope class="prg-dock" [attr.aria-label]="label()">
          <ul>
            @for (p of pins(); track p.pin.key) {
              <li [attr.data-freshness]="p.fresh.kind">
                <button #opener type="button" class="prg-dock-open" [attr.aria-current]="open() === p.pin.key ? 'true' : null" (click)="show(p.pin.key, opener)">
                  <span class="prg-dock-title">{{ p.title }}</span>
                  <span class="prg-dock-fresh"><i aria-hidden="true"></i>{{ p.text }}</span>
                </button>
                <button type="button" class="prg-dock-unpin" [attr.aria-label]="'Unpin ' + p.title" (click)="unpin(p.pin.key)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7m0-7l-7 7" /></svg></button>
              </li>
            }
          </ul>
        </nav>
      }
      <ng-content />
    </div>
    @for (s of subject() ? [subject()!] : []; track s.key) { <aside [prgDrawer]="s" [width]="width()" (widthChange)="width.set($event)"></aside> }
  `,
})
export class ParergonWorkspace implements PrgWorkspace {
  /** The pins. Bind it, `[(dock)]`, to keep them yourself: `serializeDock` and `hydrateDock` store them and check them again. */
  readonly dock = model<Dock>(emptyDock());
  /** Your clock, for when a pin was made. */
  readonly now = input<() => Date>(() => new Date());
  /** The drawer's width to start with, in CSS pixels. The reader can change it. */
  readonly drawerWidth = input(440);
  /** The name of the dock. */
  readonly label = input("Pinned");
  /**
   * What promoting means in your app (adding to a report, a dashboard, a case). With it, the drawer
   * has a button named by `promoteLabel` that hands you the artifact; without it, there is none.
   */
  readonly onPromote = input<(record: ArtifactRecord) => void>();
  /** Name it for what it does: "Add to report". */
  readonly promoteLabel = input("Promote");

  readonly live = signal<ReadonlyMap<string, LiveArtifact>>(new Map());
  readonly open = signal<string | undefined>(undefined);
  private opener: HTMLElement | undefined;

  protected readonly subject = computed(() => (this.open() ? subjectOf(this.open()!, this.dock(), this.live()) : undefined));
  protected readonly pins = computed(() =>
    this.dock().pins.map((pin) => {
      const fresh = pinFreshness(pin, this.live().get(pin.key));
      return { pin, fresh, title: titleOf(pin), text: freshnessText(fresh, pin) };
    }),
  );
  protected readonly width = linkedSignal(() => drawerWidth(this.drawerWidth()));
  private readonly room = signal(Infinity);
  /** Beside the conversation only while the conversation keeps a readable width; otherwise a sheet. */
  protected readonly narrow = computed(() => this.room() < MAIN_MIN + this.width() + 20);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    // Measured on the workspace itself, so it is right inside a narrow column on a wide screen too.
    afterNextRender({
      read: () => {
        if (typeof ResizeObserver === "undefined") return;
        const watch = new ResizeObserver(() => this.room.set(el.clientWidth));
        watch.observe(el);
        destroy.onDestroy(() => watch.disconnect());
      },
    });
    // A pinned artifact that is unpinned while open, and was never live, has nothing left to show.
    effect(() => {
      if (this.open() && !this.subject()) this.open.set(undefined);
    });
  }

  see(runId: string, artifact: Artifact, history: boolean): () => void {
    const key = pinKey(runId, artifact.id);
    this.live.update((m) => new Map(m).set(key, { runId, artifact, history }));
    return () =>
      this.live.update((m) => {
        if (m.get(key)?.artifact !== artifact) return m;
        const next = new Map(m);
        next.delete(key);
        return next;
      });
  }
  pin(runId: string, artifact: Artifact): void {
    this.dock.update((dock) => pinArtifact(dock, runId, artifact, untracked(this.now)().toISOString()));
  }
  unpin(key: string): void {
    this.dock.update((dock) => unpin(dock, key));
  }
  show(key: string, from?: HTMLElement): void {
    this.opener = from;
    this.open.set(key);
  }
  close(): void {
    this.open.set(undefined);
    // Back where the reader was, as a dialog returns focus; the opener may be gone, then nowhere.
    if (this.opener?.isConnected) this.opener.focus();
    this.opener = undefined;
  }
}
