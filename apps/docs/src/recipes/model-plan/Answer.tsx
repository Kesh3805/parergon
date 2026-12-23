import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type EngineStore } from "@parergon/react";
import "@parergon/react/styles.css";

/** One store for the chat. It checks every event again, whatever the server sent. */
export const store: EngineStore = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });

/** Call this for each event that arrives, in any transport: one line of JSON, a server-sent event, a socket message. */
export const receive = (event: unknown) => store.dispatch([event]);

export function Answer({ id }: { readonly id: string }) {
  return (
    <ParergonProvider>
      <ParergonMessage store={store} messageId={id} />
    </ParergonProvider>
  );
}
