import { fromA2UI, PARERGON_A2UI_CATALOG } from "@parergon/react/adapters";
import { defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog } from "@parergon/react";

// What the agent sends. The second figure is one it made up.
const fromAgent = [
  {
    version: "1.0",
    createSurface: {
      surfaceId: "s",
      catalogId: PARERGON_A2UI_CATALOG,
      components: [
        { id: "root", component: "Stack", children: ["real", "invented"] },
        { id: "real", component: "Kpi", label: "Revenue", unit: "USD", value: { "@path": "/host/revenue" } },
        { id: "invented", component: "Kpi", label: "Profit", unit: "USD", value: 999000 },
      ],
    },
  },
];

const { message } = fromA2UI(fromAgent, {
  registry: registryFromCatalog(defaultCatalog),
  policy: { actions: ["a2ui"] },
  hostData: { revenue: 1482000 }, // The agent reads this as /host/revenue. It cannot write to it.
});

export default function FromAgent() {
  return (
    <ParergonProvider actions={{ a2ui: { handler: (event) => console.log("send to the agent", event) } }}>
      <ParergonMessage message={message} />
    </ParergonProvider>
  );
}
