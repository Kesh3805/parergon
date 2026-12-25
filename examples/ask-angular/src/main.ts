import { Chat } from "@ai-sdk/angular";
import { Component, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { ParergonMessage, provideParergon } from "@parergon/angular";
import { ParergonAskAnswer, resultOf, type Ask, type DeskAnswer } from "@parergon/angular/ask";
import "@parergon/angular/ask.css";
import "@parergon/angular/styles.css";
import type { UIMessage } from "ai";
import "../../ask/src/page.css";

type Part = UIMessage["parts"][number];

@Component({
  selector: "app-root",
  imports: [ParergonAskAnswer, ParergonMessage],
  template: `
    <main>
      <h1>Ask the shop</h1>
      @for (m of chat.messages; track m.id) {
        @if (m.role === "user") {
          <h2>{{ words(m) }}</h2>
        } @else {
          <article>
            @for (p of m.parts; track $index) {
              @if (answerIn(p); as answer) {
                <parergon-ask-answer [answer]="answer" [data]="rows(answer)" (changed)="keep(p, $event)" />
              } @else if (p.type === "text" && p.text.trim()) {
                <parergon-message [id]="m.id + $index" [message]="p.text" [streaming]="p.state === 'streaming'" />
              }
            }
          </article>
        }
      }
      <p class="wait" role="status">{{ busy() ? "Working it out" : silent() ? "No answer came of that. Try asking it another way." : "" }}</p>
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
  answerIn = (p: Part) => (p.type === "tool-answer" && "output" in p && p.state === "output-available" ? (p.output as DeskAnswer) : undefined);
  /** A reply with nothing to see: an ask that was sent back, and nothing after it. */
  silent = () => {
    const m = this.chat.messages.at(-1);
    return !this.chat.error && m?.role === "assistant" && !m.parts.some((p) => (p.type === "text" ? p.text.trim() : "message" in (this.answerIn(p) ?? {})));
  };
  rows = (a: DeskAnswer) => ("source" in a ? resultOf(this.chat.messages, a.source) : undefined);

  /** The next question is about what is on the page, so the message keeps what an answer was changed to. */
  keep(part: Part, ask: Ask) {
    const id = "toolCallId" in part ? part.toolCallId : undefined;
    this.chat.messages = this.chat.messages.map((m) => ({ ...m, parts: m.parts.map((p) => ("toolCallId" in p && p.toolCallId === id && "output" in p ? ({ ...p, output: { ...(p.output as object), now: ask } } as Part) : p)) }));
  }
  ask(event: Event) {
    event.preventDefault();
    const text = this.text().trim();
    if (!text || this.busy()) return;
    void this.chat.sendMessage({ text });
    this.text.set("");
  }
}

bootstrapApplication(App, { providers: [provideParergon({})] }).catch((e: unknown) => console.error(e));
