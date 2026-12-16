import { defaultCatalog, defineComponent, ParergonMessage, ParergonProvider, s, type NormalizedMessageInput } from "@parergon/react";

const Seats = defineComponent<{ label: string; taken: number; of: number }>({
  definition: {
    type: "Seats",
    role: "data",
    props: s.object({ label: s.string(), taken: s.number(), of: s.number() }),
    bindable: ["taken", "of"],
    requiresBinding: ["taken", "of"], // The model may place it. Only your data may fill it.
  },
  component: ({ props }) => (
    <figure className="seats">
      <div role="img" aria-label={`${props.label}: ${props.taken} of ${props.of} taken`}>
        {Array.from({ length: props.of }, (_, i) => (
          <i key={i} data-taken={i < props.taken || undefined} />
        ))}
      </div>
      <figcaption>
        {props.label}, {props.taken} of {props.of} taken
      </figcaption>
    </figure>
  ),
  fallbackText: (props) => props.label,
});

const catalog = { ...defaultCatalog, Seats };

const message: NormalizedMessageInput = {
  id: "room",
  parts: [
    { type: "text", id: "intro", text: "The workshop is **almost full**." },
    {
      type: "surface",
      id: "room",
      surface: {
        id: "room",
        revision: 0,
        rootId: "seats",
        nodes: { seats: { id: "seats", type: "Seats", props: { label: "Friday workshop", taken: { path: "/taken" }, of: { path: "/capacity" } } } },
      },
    },
  ],
};

export default function CustomComponent() {
  return (
    <ParergonProvider registry={catalog}>
      <ParergonMessage message={message} data={{ taken: 21, capacity: 24 }} />
    </ParergonProvider>
  );
}
