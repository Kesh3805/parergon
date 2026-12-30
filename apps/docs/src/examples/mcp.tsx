import { ParergonProvider } from "@parergon/react";
import { ToolAnswer } from "@parergon/react/tool-answer";

/** As an MCP server sends it: words for the model, and the data beside them. */
const result = {
  content: [{ type: "text", text: "Three warehouses, 1,284 parcels waiting." }],
  structuredContent: {
    warehouses: [
      { city: "Rotterdam", parcels_waiting: 612 },
      { city: "Gdańsk", parcels_waiting: 431 },
      { city: "Porto", parcels_waiting: 241 },
    ],
  },
  isError: false,
};

export default function Mcp() {
  return (
    <ParergonProvider>
      <ToolAnswer result={result} fallback={<p>Three warehouses, 1,284 parcels waiting.</p>} />
    </ParergonProvider>
  );
}
