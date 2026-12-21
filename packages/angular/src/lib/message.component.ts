import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from "@angular/core";
import { computeFrame, createRegistry, DEFAULT_LIMITS, displayableText, messageFromText, normalizeMessage, type Diagnostic, type EngineStore, type Frame, type Message, type Registry } from "@parergon/core";
import { standardDefinitions } from "@parergon/core/catalog";
import { DRAWN, PrgNode } from "./node.component.js";

/** The components this package draws, checked by the same definitions React uses. Nothing it cannot draw is accepted. */
export const standardRegistry: Registry = createRegistry(Object.values(standardDefinitions).filter((d) => DRAWN.has(d.type)));

export type ParergonTheme = "system" | "light" | "dark";

interface Shown {
  readonly message: Message | undefined;
  readonly diagnostics: readonly Diagnostic[];
  readonly fallback: string;
}

/**
 * One answer: its words, and the surfaces the model chose, drawn from the host's data.
 *
 * Give it a finished `message` (the same JSON the React renderer takes, or plain text), or a `store`
 * and `messageId` to follow a stream. Nothing the model sends is run: surfaces are checked against
 * the definitions in `@parergon/core/catalog`, and a figure comes only from `data`.
 */
@Component({
  selector: "parergon-message",
  imports: [PrgNode],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // A custom element is inline, and an inline box cannot be a size container: every container query in
  // the stylesheet would quietly stop answering. React's message is a div; this host is a block like it.
  host: {
    class: "prg-message",
    style: "display: block",
    "[attr.data-parergon-theme]": "theme()",
    "[attr.data-status]": "current()?.status ?? null",
    "[attr.aria-busy]": "streaming() || null",
  },
  template: `
    @if (current(); as m) {
      @for (part of m.parts; track part.id; let i = $index) {
        @if (gaps().has(i)) { <p class="prg-omitted">Part of this answer could not be shown.</p> }
        @switch (part.type) {
          @case ("text") {
            <div class="prg-plain">
              @for (p of paragraphs(part.text, streaming() && i === lastText()); track $index) { <p>{{ p }}</p> }
            </div>
          }
          @case ("tool") {
            @if (part.state !== "complete") {
              <div class="prg-tool" [attr.data-state]="part.state" role="status">{{ part.state === "pending" ? "Running " + part.toolName + "…" : part.toolName + " failed" + (part.errorText ? ": " + part.errorText : "") }}</div>
            }
          }
          @case ("surface") {
            @if (frames().get(part.id); as f) {
              <div class="prg-surface" [attr.data-surface]="f.surfaceId"><prg-node [id]="f.rootId" [frame]="f" [streaming]="streaming()" /></div>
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
export class ParergonMessage {
  /** A finished message, or plain text. Ignored when `store` is given. */
  readonly message = input<unknown>();
  /** Your data, which bound props read. The model never supplies a figure. */
  readonly data = input<unknown>();
  readonly id = input("message");
  /** A store that a stream feeds (`createEngineStore`), and the message in it to show. */
  readonly store = input<EngineStore>();
  readonly messageId = input<string>();
  readonly theme = input<ParergonTheme>("system");
  /** The definitions to check surfaces against. Default: the standard set this package draws. */
  readonly registry = input<Registry>(standardRegistry);
  /** Everything refused or corrected, once each. */
  readonly diagnostic = output<Diagnostic>();

  private readonly version = signal(0);

  protected readonly snapshot = computed<Shown>(() => {
    if (this.store()) return { message: undefined, diagnostics: [], fallback: "" };
    const input = this.message();
    const raw: unknown = typeof input === "string" ? messageFromText(this.id(), input, "complete") : input;
    const data = this.data();
    const withData = raw && typeof raw === "object" && data !== undefined ? { ...(raw as object), data } : raw;
    const result = normalizeMessage(withData, { limits: DEFAULT_LIMITS, registry: this.registry() });
    if (!result.ok) return { message: undefined, diagnostics: result.diagnostics, fallback: typeof input === "string" ? input : "" };
    return { message: result.message, diagnostics: result.diagnostics, fallback: "" };
  });

  protected readonly current = computed<Message | undefined>(() => {
    const store = this.store();
    const id = this.messageId();
    if (!store) return this.snapshot().message;
    this.version();
    return id ? store.getMessage(id) : undefined;
  });

  protected readonly streaming = computed(() => this.current()?.status === "streaming");

  protected readonly frames = computed(() => {
    const m = this.current();
    const store = this.store();
    this.version();
    const frames = new Map<string, Frame>();
    if (!m) return frames;
    for (const part of m.parts) {
      if (part.type !== "surface") continue;
      const frame = store ? store.getFrame(m.id, part.id) : computeFrame(m, part.surface, { registry: this.registry(), limits: DEFAULT_LIMITS });
      if (frame) frames.set(part.id, frame);
    }
    return frames;
  });

  /** Said only once the answer has ended: until then a corrected surface may still take its place. */
  protected readonly gaps = computed(() => {
    const m = this.current();
    return new Set(!m || this.streaming() ? [] : (m.refused ?? []).map((r) => Math.min(r.at, m.parts.length)));
  });

  protected readonly lastText = computed(() => this.current()?.parts.reduce((last, p, i) => (p.type === "text" ? i : last), -1) ?? -1);

  /** Text shows as paragraphs. Markdown is not drawn by this package yet. */
  protected paragraphs(text: string, streaming: boolean): string[] {
    return displayableText(text, streaming).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  }

  constructor() {
    const destroy = inject(DestroyRef);
    effect((cleanup) => {
      const store = this.store();
      if (!store) return;
      cleanup(store.subscribe(() => this.version.update((v) => v + 1)));
    });
    const said = new Set<string>();
    effect(() => {
      const found = [...this.snapshot().diagnostics, ...[...this.frames().values()].flatMap((f) => f.diagnostics).filter((d) => !this.streaming() || d.code !== "value.missing")];
      for (const d of found) {
        const key = `${d.code}|${d.surfaceId ?? ""}|${d.nodeId ?? ""}|${d.message}`;
        if (said.has(key)) continue;
        said.add(key);
        this.diagnostic.emit(d);
      }
    });
    destroy.onDestroy(() => said.clear());
  }
}
