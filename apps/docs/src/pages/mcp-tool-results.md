An MCP tool gives its result in an envelope: `content`, a list of texts and pictures, and often `structuredContent`, the data itself. Shown as it comes, a reader gets JSON. Give the whole envelope to `ToolAnswer` and it draws the data inside.

## Try it

::example mcp

Nothing about warehouses was written for this. The layout comes from the shape of the data, and no model is asked.

## What it reads

| The tool sent | What is drawn |
|---|---|
| `structuredContent` | That data |
| JSON as text | The data in the text |
| Several texts, each a JSON object | One list with a row for each.{{before 0.1.0-alpha.2}} Not in {{released}}{{/before}} |
| Words | Your `fallback` |
| `isError: true` | Your `fallback`, so your app words the error |
| Pictures and files | Your `fallback`, or the data beside them. The picture is yours to show |

An envelope is known by having the protocol's fields and no others. A record of your own that has a `content` field stays what it is.

## With the AI SDK

`createMCPClient` gives the envelope as it came, unless you write an `outputSchema` for the tool. Then it gives the data alone. Both work here, so a tool that a server adds tomorrow needs no code from you. Its part of the message has the type `dynamic-tool`:

```tsx
import { ToolAnswer } from "@parergon/react/tool-answer";
import "@parergon/react/tool-answer.css";

if (part.type === "dynamic-tool" && part.state === "output-available" && shown.has(part.toolName)) {
  return <ToolAnswer result={part.output} fallback={<YourToolResult part={part} />} />;
}
```

`shown` is a list of tools that you keep. A server you do not run can send anything, so name the ones whose results this reader may see.

## In Angular

```html
<parergon-tool-answer [result]="result()"><p>Nothing to show.</p></parergon-tool-answer>
```

[Install and styles](/angular).

## To correct what it draws

`readResult(result)`, from `@parergon/react/describe`, opens the same envelope and returns the `data` and `descriptors` that `ParergonMessage` takes. It also draws a tool's words as they are, and reports what it left, such as a picture, through `onProblem`. Write the paths of [your fixes](/automatic) for the data inside, without `/structuredContent`.{{before 0.1.0-alpha.2}} In {{released}}, on npm now, `readResult` does not open the envelope yet: give it `result.structuredContent`.{{/before}}

Whole amounts of money may be dollars or cents, and nothing in them says which. Say it with `amounts="whole"` or `amounts="cents"`.

## Questions

### Is this the same as MCP Apps?

No. There the server sends an interface of its own, which your app shows in a frame. Here the server sends data, and your app draws it with its own look.

### Does Parergon connect to the MCP server?

No. Your client calls the tool. Parergon draws what comes back, and sends nothing.

> Not shown: that it reads the results of every server well. In our own trial, pages an agent wrote by hand did better on servers nobody had seen before. `inspectResult(result)` says what would be drawn, so try it on your own tools first.
