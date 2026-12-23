import { defaultCatalog, defineComponent, ParergonMessage, ParergonProvider, s, type JsonValue, type NormalizedMessageInput } from "@parergon/react";
import "@parergon/react/styles.css";

const Seats = defineComponent<{ label: string; taken: number; of: number }>({
  definition: {
    type: "Seats",
    role: "data",
    description: "How many seats of a room are taken",
    props: s.object({ label: s.string(), taken: s.number(), of: s.number() }),
    bindable: ["taken", "of"],
    requiresBinding: ["taken", "of"], // The model may place it. Only your data may fill it.
  },
  component: ({ props }) => (
    <figure>
      <meter min={0} max={props.of} value={props.taken} aria-label={props.label} />
      <figcaption>
        {props.label}: {props.taken} of {props.of} taken
      </figcaption>
    </figure>
  ),
  fallbackText: (props) => props.label,
});

/** Give the same catalog to `promptFor`, `checkPlan` and `registryFromCatalog`. */
export const catalog = { ...defaultCatalog, Seats };

export function Room({ message, data }: { readonly message: NormalizedMessageInput; readonly data: JsonValue }) {
  return (
    <ParergonProvider registry={catalog} onDiagnostic={(d) => console.warn(d.code, d.message)}>
      <ParergonMessage message={message} data={data} />
    </ParergonProvider>
  );
}
