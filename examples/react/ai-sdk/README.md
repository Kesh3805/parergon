# Parergon on the AI SDK

A small chat. The AI SDK carries the messages, a real model plans each answer, and the figures come from `src/data.ts`.

```sh
pnpm install
pnpm --filter @parergon/core --filter @parergon/react run build
```

Put a [Gemini key](https://aistudio.google.com/apikey) in a file named `.env` here, as `GEMINI_API_KEY=...`. Git ignores it. Then:

```sh
pnpm --filter parergon-example-ai-sdk dev
```

Open http://localhost:5190 and ask how revenue is moving.

| File | What it does |
|---|---|
| `server.ts` | Looks the data up, asks for a plan, checks it, asks once more if it is wrong, and streams the answer |
| `src/main.tsx` | `useChat`, and one function that turns its message into Parergon's |
| `src/message.ts` | The two parts this app adds to a message: the data and the plan |

The model is told what the fields are called and not what they hold. For another provider, change the two lines in `server.ts` that name Google.
