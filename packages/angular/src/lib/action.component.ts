import { afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, viewChild } from "@angular/core";
import type { FrameNode } from "@parergon/core";
import { outcome, type ActionHandle } from "./actions.js";
import { PrgIcon } from "./view.js";

/**
 * The question an app set on an action. It takes focus itself when it opens, not its Confirm button:
 * Enter pressed twice, or held, would answer a question nobody read. Escape is no.
 */
@Component({
  selector: "div[prgConfirm]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-confirm", role: "alertdialog", tabindex: "-1", "[attr.aria-label]": "action().confirmText()", "(keydown.escape)": "$event.stopPropagation(); action().cancel()" },
  template: `
    <span>{{ action().confirmText() }}@if (action().sends(); as sends) {<small>Sends {{ sends }}</small>}</span>
    <button type="button" class="prg-button" data-variant="primary" (click)="action().confirm()">Confirm</button>
    <button type="button" class="prg-button" (click)="action().cancel()">Cancel</button>
  `,
})
export class PrgConfirm {
  readonly action = input.required<ActionHandle>();

  constructor() {
    const box = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender({ write: () => box.nativeElement.focus() });
  }
}

/** How an action answers: the question, then working, done or failed, said politely. */
@Component({
  selector: "prg-action-feedback",
  imports: [PrgConfirm, PrgIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @let s = action().state();
    @if (s.status === "confirming") { <div #box prgConfirm [action]="action()"></div> }
    <span class="prg-action-status" role="status" [attr.data-status]="s.status">@if (s.status === "success") {<svg prgIcon="success"></svg>}{{ said() }}</span>
  `,
})
export class PrgActionFeedback {
  readonly action = input.required<ActionHandle>();
  /** The control that asked: focus goes back to it when the question closes. */
  readonly trigger = input.required<HTMLElement>();
  private readonly box = viewChild("box", { read: ElementRef<HTMLElement> });
  protected readonly said = computed(() => outcome(this.action().state()));

  constructor() {
    // Runs before this view is redrawn, while the question, and focus inside it, is still in the page.
    effect(() => {
      if (this.action().state().status !== "confirming" && this.box()?.nativeElement.contains(document.activeElement)) this.trigger().focus();
    });
  }
}

/** aria-disabled, not disabled: a disabled button drops keyboard focus to the page. */
@Component({
  selector: "div[prgButton]",
  imports: [PrgActionFeedback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-action" },
  template: `
    <button #button type="button" class="prg-button" [attr.data-variant]="node().props['variant'] ?? 'secondary'" [attr.aria-disabled]="action().blocked() || null" (click)="action().run()">{{ node().props["label"] }}</button>
    <prg-action-feedback [action]="action()" [trigger]="button" />
  `,
})
export class PrgButton {
  readonly node = input.required<FrameNode>();
  readonly action = input.required<ActionHandle>();
}

/** A form groups controls; sending it runs its action with the payload, state values included. */
@Component({
  selector: "form[prgForm]",
  imports: [PrgActionFeedback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-form", "[attr.aria-labelledby]": "node().props['title'] ? uid() + '-h' : null", "(submit)": "$event.preventDefault(); action().run()" },
  template: `
    @if (node().props["title"]; as title) { <h3 class="prg-section-title" [id]="uid() + '-h'">{{ title }}</h3> }
    <ng-content />
    <div class="prg-action">
      <button #button type="submit" class="prg-button" data-variant="primary" [attr.aria-disabled]="action().blocked() || null">{{ node().props["submitLabel"] ?? "Submit" }}</button>
      <prg-action-feedback [action]="action()" [trigger]="button" />
    </div>
  `,
})
export class PrgForm {
  readonly node = input.required<FrameNode>();
  readonly action = input.required<ActionHandle>();
  readonly uid = input.required<string>();
}
