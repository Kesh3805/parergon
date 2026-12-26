// Answers that show the rest of the catalog, and one laid out with no model at all.
import { ChangeDetectionStrategy, Component, computed, input, signal } from "@angular/core";
import { defaultCatalog, defineComponent, ParergonMessage, s, type PrgPart } from "@parergon/angular";
import { describeData } from "@parergon/angular/describe";

// Three results a tool might return. Nothing about their layout is written anywhere.
const results = {
  Orders: {
    openOrders: 184,
    monthlyOrders: ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"].map((month, i) => ({ month, orders: [210, 236, 228, 251, 263, 279][i] })),
  },
  Stock: {
    stock: [
      { item: "Oak desk", onHand: 42, reorderAt: 20 },
      { item: "Task chair", onHand: 118, reorderAt: 60 },
      { item: "Desk lamp", onHand: 9, reorderAt: 25 },
      { item: "Monitor arm", onHand: null, reorderAt: 15 },
    ],
  },
  "One customer": { customer: { name: "Harbour House", city: "Lisbon", since: "2021-03-04", openInvoices: 2 } },
};
type Name = keyof typeof results;

// A component of the app's own. Its rules are checked like the built-in ones: `free` must come from data.
@Component({
  selector: "app-seats",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = part().props;
    <figure class="seats">
      <figcaption>{{ p.label }}</figcaption>
      <div role="img" [attr.aria-label]="p.free + ' of ' + p.of + ' seats free'">
        @for (taken of seats(); track $index) { <i [class.taken]="taken"></i> }
      </div>
      <small>{{ p.free }} of {{ p.of }} seats free</small>
    </figure>
  `,
})
class Seats {
  readonly part = input.required<PrgPart<{ label: string; free: number; of: number }>>();
  protected readonly seats = computed(() => Array.from({ length: Math.min(60, this.part().props.of) }, (_, i) => i >= this.part().props.free));
}
const catalog = {
  ...defaultCatalog,
  Seats: defineComponent<{ label: string; free: number; of: number }>({
    definition: { type: "Seats", role: "data", props: s.object({ label: s.string(), free: s.number(), of: s.number() }), bindable: ["free", "of"], requiresBinding: ["free", "of"] },
    component: Seats,
    fallbackText: (p) => `${p.label}: ${p.free} of ${p.of} seats free`,
  }),
};

const handover = {
  id: "handover",
  status: "complete",
  parts: [
    {
      type: "surface",
      id: "s1",
      surface: {
        id: "s1",
        revision: 0,
        rootId: "root",
        nodes: {
          root: { id: "root", type: "Stack", props: {}, children: ["photo", "words", "lists", "seats", "code", "source"] },
          photo: { id: "photo", type: "Image", props: { src: { path: "/photo" }, alt: "A sailing boat in a harbour at sunset", caption: "The venue is a short walk from the harbour." } },
          words: { id: "words", type: "Markdown", props: { text: "Doors open at **08:30**. The hall is booked until six, so the last session has to end by *17:30*." } },
          lists: { id: "lists", type: "Stack", props: {}, children: ["todo", "plan"] },
          todo: { id: "todo", type: "Checklist", props: { title: "Before the day", items: { path: "/todo" }, labelKey: "what", doneKey: "done" } },
          plan: { id: "plan", type: "Timeline", props: { title: "The day", items: { path: "/plan" }, labelKey: "what", dateKey: "at" } },
          seats: { id: "seats", type: "Seats", props: { label: "Main hall", free: { path: "/free" }, of: { path: "/seats" } } },
          code: { id: "code", type: "CodeBlock", props: { title: "Fetch the guest list", language: "ts", code: 'const guests = await api.guests({ event: "offsite" });\nconst late = guests.filter((g) => g.arrives > "09:00");' } },
          source: { id: "source", type: "Citation", props: { label: "Venue handbook", href: "https://parergon.ostriumlabs.org/docs/", source: "Events team" } },
        },
      },
    },
  ],
};
const handoverData = {
  photo: "/harbour.svg",
  todo: [{ what: "Send the final headcount", done: true }, { what: "Confirm the projector", done: true }, { what: "Print name cards", done: false }],
  plan: [{ what: "Doors open", at: "2026-10-12" }, { what: "Workshops", at: "2026-10-13" }, { what: "Wrap-up and travel", at: "2026-10-14" }],
  free: 14,
  seats: 48,
};

@Component({
  selector: "app-answers",
  imports: [ParergonMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Laid out from the data alone</h2>
    <p class="note">No model wrote a layout here. <code>describeData</code> reads the result, and the layout follows from what is in it.</p>
    <div class="pick" role="group" aria-label="Result">
      @for (name of names; track name) { <button type="button" [attr.aria-pressed]="name === picked()" (click)="picked.set(name)">{{ name }}</button> }
    </div>
    <parergon-message message="" [id]="picked()" [data]="result()" [descriptors]="descriptors()" />
    <h2>Words, pictures and lists</h2>
    <p class="note">The seats are a component this app added. The picture's address is in the data, and loads because the app allows its own files.</p>
    <parergon-message [message]="handover" [data]="handoverData" [catalog]="catalog" [urlPolicy]="urls" />
  `,
})
export class Answers {
  protected readonly names = Object.keys(results) as Name[];
  protected readonly picked = signal<Name>("Orders");
  protected readonly result = computed(() => results[this.picked()]);
  protected readonly descriptors = computed(() => describeData(this.result()));
  protected readonly handover = handover;
  protected readonly handoverData = handoverData;
  protected readonly catalog = catalog;
  /** This app's own files, and links to one site. An address that comes from data needs a list of origins. */
  protected readonly urls = { allowRelative: true, origins: ["https://parergon.ostriumlabs.org"] };
}
