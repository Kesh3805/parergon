# Parergon in assistant-ui

A chat built on [assistant-ui](https://www.assistant-ui.com). assistant-ui keeps the thread,
the composer and the message list. Parergon draws each tool result inside the message:
sales by month, a comparison of three plans, and a tool call that fails.

The answers are scripted in `src/model.ts`. No model, key or network is needed.

## Run it

[Open it in StackBlitz](https://stackblitz.com/github/Kesh3805/parergon/tree/c8ef10d340f0fb2f584b155a619e7596890d1970/examples/react/assistant-ui), in the browser. It takes about a minute to start.

On its own, with Parergon from npm:

```sh
npx degit Kesh3805/parergon/examples/react/assistant-ui my-app
cd my-app
npm install
npm run dev
```

To work on it inside the repository, from its root:

```sh
pnpm install
pnpm --filter "@parergon/react..." run build
pnpm --filter parergon-example-assistant-ui run dev
```

## The lines that matter

In the message (`src/main.tsx`):

```tsx
if (part.type === "tool-call") return part.toolUI ?? <ToolResult {...part} />;
```

In `src/ToolResult.tsx`:

```tsx
return <ToolAnswer result={result} fallback={<p>{String(result)}</p>} />;
```

Import `@parergon/react/tool-answer.css` once. A tool that has its own assistant-ui tool UI keeps it.
Show only results your reader may see: this example draws every tool without its own UI.
