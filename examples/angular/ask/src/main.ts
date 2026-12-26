import { Chat } from "@ai-sdk/angular";
import { Component, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { ParergonMessage, provideParergon } from "@parergon/angular";
import { ParergonAskPart } from "@parergon/angular/ask";
import "@parergon/angular/ask.css";
import "@parergon/angular/styles.css";
import type { UIMessage } from "ai";
import "../../../react/ask/src/page.css";

@Component({
  selector: "app-root",
  imports: [ParergonAskPart, ParergonMessage],
  template: `
    <main>
      <h1>Ask the shop</h1>
      @for (m of chat.messages; track m.id) {
        @if (m.role === "user") {
          <h2>{{ words(m) }}</h2>
        } @else {
          <article>
            @for (p of m.parts; track $index) {
              @if (p.type !== "text") {
                <parergon-ask-part [part]="p" [chat]="chat" />
              } @else if (p.text.trim()) {
                <parergon-message [id]="m.id + $index" [message]="p.text" [streaming]="p.state === 'streaming'" />
              }
            }
          </article>
        }
      }
      <p class="wait" role="status">{{ busy() ? "Working it out" : "" }}</p>
      @if (chat.error; as error) {
        <p role="alert">{{ error.message }}</p>
      }
      <form (submit)="ask($event)">
        <input aria-label="Question" #box [value]="text()" (input)="text.set(box.value)" placeholder="Which market sold the most last month?" />
        <button [disabled]="busy()">Ask</button>
      </form>
    </main>
  `,
})
class App {
  readonly chat = new Chat({});
  readonly text = signal("");
  busy = () => this.chat.status === "submitted" || this.chat.status === "streaming";
  words = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");

  ask(event: Event) {
    event.preventDefault();
    const text = this.text().trim();
    if (!text || this.busy()) return;
    void this.chat.sendMessage({ text });
    this.text.set("");
  }
}

bootstrapApplication(App, { providers: [provideParergon({})] }).catch((e: unknown) => console.error(e));
