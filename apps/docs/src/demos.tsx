/** One built-in component, drawn by the engine from the same example the Studio uses. */
import { useState } from "react";
import { everything } from "../../studio/src/everything";
import { FIXTURES, fixtureMessage } from "../../studio/src/catalog-fixtures";
import { ParergonMessage, ParergonProvider, type HostAction, type NormalizedMessageInput } from "./host";

export function ComponentDemo({ type }: { readonly type: string }) {
  const [sent, setSent] = useState<string>();
  const [{ message, data }] = useState(() => fixtureMessage(type, FIXTURES[type]!));
  const actions: Record<string, HostAction> = { "catalog.demo": { handler: (payload) => setSent(JSON.stringify(payload ?? {})) } };
  return (
    <ParergonProvider registry={everything} actions={actions}>
      <ParergonMessage message={message as unknown as NormalizedMessageInput} data={data} mode="planned" />
      {sent ? (
        <p className="console" role="status">
          Your app received <code>{sent}</code>
        </p>
      ) : null}
    </ParergonProvider>
  );
}
