import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, forwardRef, inject, input, output, signal, untracked, type Signal } from "@angular/core";
import { compose, computeFrame, DEFAULT_LIMITS, isFrameCurrent, messageFromText, normalizeMessage, placeSurface, readerChanges, type DataAnnotations, type DataDescriptor, type Diagnostic, type EngineStore, type Frame, type FrameContext, type JsonValue, type Message, type Policy, type ReaderChange, type Registry, type Surface, type UrlPolicy, validateSurface } from "@parergon/core";
import { brandStyle, type Brand } from "@parergon/core/brand";
import { toolWords } from "@parergon/core/catalog";
import { PRG_ACTION_HOST, type HostActions, type PrgActionHost } from "./actions.js";
import { Arrival } from "./arrival.js";
import { defaultCatalog, registryFromCatalog, type Catalog } from "./catalog.js";
import { PRG_CONFIG, PRG_CONTEXT, type ParergonConfig, type ParergonMotion, type ParergonTheme, type PrgContext } from "./context.js";
import { PRG_LOCAL_STATE, type PrgLocalState } from "./state.js";
import { PrgSurface } from "./surface.component.js";
import { PrgPlainText, PrgText } from "./text.component.js";

/** markdown: words only · auto (the default): the surfaces the model wrote, else one laid out from `descriptors` · planned: the model's surfaces only. */
export type ParergonMode = "markdown" | "auto" | "planned";

const COMPOSED_SURFACE_ID = "parergon-auto";
const NO_DIAGNOSTICS: readonly Diagnostic[] = Object.freeze([]);
const NO_STATE: { readonly [key: string]: unknown } = Object.freeze({});

/** Each surface's local state, kept for one message: a new message starts from its defaults. */
interface Local {
  readonly owner: string | undefined;
  readonly surfaces: { readonly [surfaceId: string]: { readonly values: { readonly [key: string]: unknown }; readonly version: number } };
}

/** The words of an answer that could not be read as one. */
function textOf(input: unknown): string {
  if (typeof input === "string") return input;
  const parts = (input as { parts?: unknown } | null | undefined)?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p: { type?: unknown; text?: unknown } | null | undefined) => (p?.type === "text" && typeof p.text === "string" ? p.text : ""))
    .filter(Boolean)
    .join("\n\n");
}

interface Shown {
  readonly message: Message | undefined;
  readonly diagnostics: readonly Diagnostic[];
  readonly fallback: string;
}

/**
 * One answer: its words, and the surfaces the model chose, drawn from the host's data.
 *
 * Give it a finished `message` (the same JSON the React renderer takes, or plain text), or a `store`
 * and `messageId` to follow a stream. With `descriptors` and no surface from a model, the answer lays
 * out your data itself. Nothing the model sends is run: surfaces are checked against the definitions
 * of the catalog, and a figure comes only from `data`.
 */
@Component({
  selector: "parergon-message",
  imports: [PrgSurface, PrgPlainText, PrgText],
  providers: [
    { provide: PRG_LOCAL_STATE, useExisting: forwardRef(() => ParergonMessage) },
    { provide: PRG_ACTION_HOST, useExisting: forwardRef(() => ParergonMessage) },
    { provide: PRG_CONTEXT, useExisting: forwardRef(() => ParergonMessage) },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // A custom element is inline, and an inline box cannot be a size container: every container query in
  // the stylesheet would quietly stop answering. React's message is a div; this host is a block like it.
  host: {
    class: "prg-message",
    style: "display: block",
    "[style]": "brandStyleNow()",
    "[attr.data-parergon-theme]": "theme() ?? config().theme ?? 'system'",
    "[attr.data-parergon-brand]": "brandNow()?.name ?? null",
    "[attr.data-prg-motion]": "motionNow()",
    "[attr.data-status]": "current()?.status ?? null",
    "[attr.aria-busy]": "busy() || null",
  },
  template: `
    @if (current(); as m) {
      @for (part of m.parts; track part.id; let i = $index) {
        @if (gaps().has(i)) { <p class="prg-omitted">Part of this answer could not be shown.</p> }
        @switch (part.type) {
          @case ("text") {
            @if (part.plain) { <prg-plain-text [text]="part.text" [streaming]="busy() && i === lastText()" /> } @else { <prg-text [text]="part.text" [streaming]="busy() && i === lastText()" [within]="within()" /> }
          }
          @case ("tool") {
            @if (part.state !== "complete") {
              <div class="prg-tool" [attr.data-state]="part.state" role="status">{{ toolWords(part.toolName, part.state === "error", part.errorText) }}</div>
            }
          }
          @case ("surface") {
            @if (frames().get(part.id); as f) {
              <div prgSurface [frame]="f" [streaming]="busy()"></div>
            }
          }
        }
      }
      @if (gaps().has(m.parts.length)) { <p class="prg-omitted">Part of this answer could not be shown.</p> }
      @if (m.status === "error") { <div class="prg-callout" data-tone="danger" role="alert">{{ m.error || "This answer stopped early." }}</div> }
      @if (m.stream === "resync-required") { <div class="prg-callout" data-tone="warning" role="status">Reconnecting…</div> }
    } @else if (snapshot().fallback) {
      <div class="prg-plain">{{ snapshot().fallback }}</div>
    }
  `,
})
export class ParergonMessage implements PrgLocalState, PrgActionHost, PrgContext {
  protected readonly toolWords = toolWords;
  /** A finished message, or plain text. Ignored when `store` is given. */
  readonly message = input<unknown>();
  /** Your data, which bound props read. The model never supplies a figure. */
  readonly data = input<unknown>();
  readonly id = input("message");
  /** A store that a stream feeds (`createEngineStore`), and the message in it to show. */
  readonly store = input<EngineStore>();
  readonly messageId = input<string>();
  /** For plain text: whether more of it is still arriving. */
  readonly streaming = input(false);
  /** What is known about values of `data`: loading, withheld and so on. */
  readonly annotations = input<DataAnnotations>();
  /**
   * What your data is. With none of the model's surfaces in the message, the answer is laid out from
   * these: `describeData(data)` in `@parergon/angular/describe` writes them. In every mode, a source
   * named in `provenance` is shown under the figures it stands for.
   */
  readonly descriptors = input<readonly DataDescriptor[]>();
  readonly mode = input<ParergonMode>("auto");

  // These may be set once for every message with `provideParergon`; set here, they win.
  readonly theme = input<ParergonTheme>();
  /** The components an answer may use. Default: `defaultCatalog`; spread it to add your own. */
  readonly catalog = input<Catalog>();
  /** Which links and images may be followed. Default: https, http and mailto links; no images. */
  readonly urlPolicy = input<UrlPolicy>();
  /**
   * What a Button or a Form may run, by name. An answer that names any other action is refused. A store
   * checks what it is given itself, so give it the same names: `policy: { actions: Object.keys(actions) }`.
   */
  readonly actions = input<HostActions>();
  /** Fields of your data that hold money in cents, such as `["amount"]`, when their names do not say so. As `policy.cents`. */
  readonly cents = input<readonly string[]>();
  readonly brand = input<Brand>();
  readonly motion = input<ParergonMotion>();
  /** Everything refused or corrected, once each; and each action refused or failed, as it happens. */
  readonly diagnostic = output<Diagnostic>();
  /** When the reader changes something in the answer: everything that is now not as it started. `changesForModel` puts it in words for the next question. */
  readonly changed = output<readonly ReaderChange[]>();

  private readonly version = signal(0);
  private readonly local = signal<Local>({ owner: undefined, surfaces: {} });
  /** Each surface's last frame, so a node that shows the same thing keeps its identity. */
  private readonly previous = new Map<string, Frame>();

  protected readonly config: Signal<ParergonConfig> = inject(PRG_CONFIG, { optional: true }) ?? signal<ParergonConfig>({}).asReadonly();
  readonly hostActions = computed(() => this.actions() ?? this.config().actions ?? {});
  readonly catalogNow = computed(() => this.catalog() ?? this.config().catalog ?? defaultCatalog);
  readonly markdownNow = computed(() => this.config().markdown);
  readonly descriptorsNow = this.descriptors;
  private readonly registry = computed(() => registryFromCatalog(this.catalogNow()));
  protected readonly motionNow = computed(() => this.motion() ?? this.config().motion ?? "auto");
  /** By content, so a brand, actions or a policy written out in a template do no work again. */
  protected readonly brandNow = computed(() => this.brand() ?? this.config().brand, { equal: (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b) });
  protected readonly brandStyleNow = computed(() => brandStyle(this.brandNow()));
  private readonly policyKey = computed(() => JSON.stringify([Object.keys(this.hostActions()).sort(), this.urlPolicy() ?? this.config().urlPolicy ?? null, this.cents() ?? this.config().cents ?? []]));
  private readonly policy = computed<Policy>(() => {
    const [actions, url, cents] = JSON.parse(this.policyKey()) as [string[], UrlPolicy | null, string[]];
    return url ? { actions, url, cents } : { actions, cents };
  });
  readonly urlPolicyNow = computed(() => this.policy().url);
  readonly arrival = new Arrival(
    () => this.motionNow() !== "none",
    () => this.busy(),
  );
  private gone = false;
  /** Each stored surface is checked once, however often its text or data changes. */
  private readonly results = new WeakMap<Surface, { readonly registry: Registry; readonly policy: Policy; readonly result: ReturnType<typeof validateSurface> }>();

  protected readonly snapshot = computed<Shown>(() => {
    if (this.store()) return { message: undefined, diagnostics: NO_DIAGNOSTICS, fallback: "" };
    const input = this.message();
    const raw: unknown = typeof input === "string" ? messageFromText(this.id(), input, this.streaming() ? "streaming" : "complete") : input;
    const [data, annotations] = [this.data(), this.annotations()];
    const withHost = raw && typeof raw === "object" ? { ...(raw as object), ...(data !== undefined ? { data } : {}), ...(annotations !== undefined ? { annotations } : {}) } : raw;
    const result = normalizeMessage(withHost, { limits: DEFAULT_LIMITS, registry: this.registry(), policy: this.policy() });
    if (!result.ok) return { message: undefined, diagnostics: result.diagnostics, fallback: textOf(input) };
    return { message: result.message, diagnostics: result.diagnostics, fallback: "" };
  });

  /** The store's message with the app's own data laid over it, which always wins, whatever the stream sends later. */
  private readonly laid = computed<Message | undefined>(() => {
    this.version();
    const m = this.store()?.getMessage(this.messageId() ?? "");
    const [data, annotations] = [this.data(), this.annotations()];
    return m && (data !== undefined || annotations !== undefined) ? { ...m, data: data === undefined ? m.data : (data as JsonValue), annotations: annotations ?? m.annotations } as Message : m;
  });

  /**
   * A store made without this message's registry has not checked its surfaces against what will draw them,
   * and one made with none has checked no component, binding or action. They are checked here instead, so
   * a forgotten option cannot switch validation off.
   */
  private readonly checked = computed<{ readonly message: Message | undefined; readonly diagnostics: readonly Diagnostic[] }>(() => {
    const store = this.store();
    const m = this.laid();
    if (!store || !m || store.config.registry === this.registry()) return { message: m, diagnostics: [] };
    const [registry, policy] = [this.registry(), this.policy()];
    const diagnostics: Diagnostic[] = [];
    const refused = [...(m.refused ?? [])];
    const parts: Message["parts"][number][] = [];
    for (const part of m.parts) {
      if (part.type === "surface") {
        let known = this.results.get(part.surface);
        if (known?.registry !== registry || known.policy !== policy) {
          const result = validateSurface(part.surface, { limits: store.config.limits, registry, policy, allowStaged: true, messageId: m.id });
          this.results.set(part.surface, (known = { registry, policy, result }));
        }
        if (!known.result.ok) {
          diagnostics.push(...known.result.diagnostics);
          refused.push({ id: part.id, at: parts.length });
          continue;
        }
      }
      parts.push(part);
    }
    return { message: parts.length < m.parts.length ? { ...m, parts, refused } : m, diagnostics };
  });

  private readonly given = computed<Message | undefined>(() => (this.store() ? this.checked().message : this.snapshot().message));

  /** Automatic mode asks only whether there are words, not what they say, so text that streams lays nothing out again. */
  private readonly prose = computed(() => this.given()?.parts.some((p) => p.type === "text" && p.text.trim() !== "") ?? false);
  private readonly wanted = computed(() => {
    const m = this.given();
    return m !== undefined && this.mode() === "auto" && (this.descriptors()?.length ?? 0) > 0 && !m.parts.some((p) => p.type === "surface");
  });
  private readonly givenId = computed(() => this.given()?.id);
  private readonly givenData = computed(() => this.given()?.data);
  private readonly composed = computed(() => (this.wanted() ? compose({ messageId: this.givenId()!, data: this.givenData(), descriptors: this.descriptors()!, text: this.prose() ? "prose" : "", surfaceId: COMPOSED_SURFACE_ID }) : undefined));

  /** The message as it is shown, with the surface automatic mode laid out for it. */
  protected readonly current = computed<Message | undefined>(() => {
    const m = this.given();
    const surface = this.composed()?.surface;
    if (!m || !surface) return m;
    return placeSurface(m, surface, this.descriptors()!);
  });

  /** A store with nothing for this message yet is an answer still on its way. */
  protected readonly busy = computed(() => (this.current() ? this.current()!.status === "streaming" : this.store() !== undefined));

  protected readonly frames = computed(() => {
    const m = this.current();
    const store = this.store();
    this.version();
    const local = this.local();
    const surfaces = local.owner === m?.id ? local.surfaces : {};
    const frames = new Map<string, Frame>();
    if (!m || this.mode() === "markdown") return frames;
    for (const part of m.parts) {
      if (part.type !== "surface") continue;
      const own = surfaces[part.id];
      const before = this.previous.get(part.id);
      // The store's own frame is of its own data, checked against its own definitions.
      const kept = store && this.data() === undefined && this.annotations() === undefined && store.config.registry === this.registry() ? store.getFrame(m.id, part.id) : undefined;
      const context: FrameContext = { registry: this.registry(), policy: this.policy(), limits: store?.config.limits ?? DEFAULT_LIMITS, ...(store ? { state: store.getLocalState(m.id, part.id) } : { state: own?.values ?? NO_STATE, stateVersion: own?.version ?? 0 }) };
      const last = before?.messageId === m.id ? before : undefined;
      const frame = kept ?? (last && isFrameCurrent(last, m, part.surface, context) ? last : computeFrame(m, part.surface, context, last));
      frames.set(part.id, frame);
      this.previous.set(part.id, frame);
    }
    return frames;
  });

  /** Said only once the answer has ended: until then a corrected surface may still take its place. */
  protected readonly gaps = computed(() => {
    const m = this.current();
    return new Set(!m || this.busy() || this.mode() === "markdown" ? [] : (m.refused ?? []).map((r) => Math.min(r.at, m.parts.length)));
  });

  /** Only where a link may lead from one piece to another, or every piece would be drawn again with each word of the last. */
  protected readonly within = computed(() => {
    const texts = this.current()?.parts.flatMap((p) => (p.type === "text" && !p.plain ? [p.text] : [])) ?? [];
    return texts.length > 1 && texts.some((t) => /[(:="']\s*<?#\S/.test(t)) ? texts : undefined;
  });
  protected readonly lastText = computed(() => this.current()?.parts.reduce((last, p, i) => (p.type === "text" ? i : last), -1) ?? -1);

  /** An action may end after the answer has left the page. */
  report(diagnostic: Diagnostic): void {
    if (this.gone) return;
    this.diagnostic.emit(diagnostic);
    untracked(this.config).onDiagnostic?.(diagnostic);
  }

  frameNow(surfaceId: string): Frame | undefined {
    return this.frames().get(surfaceId);
  }

  /** Sets one value of a surface's local state: a store keeps it for a stream, this message for a finished answer. */
  setState(surfaceId: string, key: string, value: unknown): void {
    const m = this.current();
    if (!m) return;
    const store = this.store();
    if (store) {
      store.setLocalState(m.id, surfaceId, key, value as JsonValue | undefined);
      return;
    }
    this.local.update((prev) => {
      const surfaces = prev.owner === m.id ? prev.surfaces : {};
      const own = surfaces[surfaceId];
      return { owner: m.id, surfaces: { ...surfaces, [surfaceId]: { values: { ...own?.values, [key]: value }, version: (own?.version ?? 0) + 1 } } };
    });
  }

  constructor() {
    const destroy = inject(DestroyRef);
    effect((cleanup) => {
      const store = this.store();
      if (!store) return;
      // This message's own version: a token for another one is no work here.
      const id = this.messageId() ?? "";
      const read = () => this.version.set(store.getVersion(id));
      read();
      cleanup(store.subscribe(read));
    });
    // Each problem is said once while it lasts: apps often build a message afresh for every render.
    let said = new Set<string>();
    effect(() => {
      const kept = this.current() && this.store()?.getDiagnostics(this.messageId() ?? "");
      const found = [...this.snapshot().diagnostics, ...(kept || []), ...this.checked().diagnostics, ...(this.composed()?.diagnostics ?? []), ...[...this.frames().values()].flatMap((f) => f.diagnostics).filter((d) => !this.busy() || d.code !== "value.missing")];
      const now = new Map(found.map((d) => [JSON.stringify(d), d]));
      const before = said;
      said = new Set(now.keys());
      // Whoever listens may read and set signals of their own.
      untracked(() => {
        for (const [key, d] of now) if (!before.has(key)) this.report(d);
      });
    });
    let told = "[]";
    effect(() => {
      const changes = readerChanges(this.frames().values());
      const now = JSON.stringify(changes);
      if (now === told) return;
      told = now;
      untracked(() => this.changed.emit(changes));
    });
    afterNextRender({ read: () => void (this.arrival.live = true) });
    destroy.onDestroy(() => {
      this.gone = true;
    });
  }
}
