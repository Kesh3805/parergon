import { ApplicationRef, ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { ParergonMessage } from "@parergon/angular";
import "./styles.js";

@Component({
  selector: "look-root",
  imports: [ParergonMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<parergon-message [message]="message()" [theme]="theme" motion="none" />`,
})
class Page {
  readonly theme = new URLSearchParams(location.search).get("theme") === "dark" ? ("dark" as const) : ("light" as const);
  readonly message = signal<unknown>("");
  constructor() {
    const app = inject(ApplicationRef);
    Object.assign(window, { show: (message: unknown) => (this.message.set(message), app.tick()) });
  }
}
void bootstrapApplication(Page);
