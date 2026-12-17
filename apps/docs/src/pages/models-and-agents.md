## Tell a model what it can use

`@parergon/react/prompt` writes the prompt for you, in two parts:

```ts
import { promptFor, questionFor } from "@parergon/react/prompt";
import { packs } from "@parergon/react/packs";

const system = promptFor(packs.shop.catalog);
const user = questionFor({ question: "Which orders are late?", data });
```

`promptFor` describes the components in your catalog and the rules the engine will hold the model to. It reads them from the same definitions, so the two cannot disagree. The text stays the same from one question to the next, so a provider can cache it. A pack makes a shorter prompt than the whole catalog.

`questionFor` says what your data is called and what kind each thing is, and leaves the values out: a model that never sees a figure cannot misquote it. Field names are shown, so keep people's names and addresses out of them.

To try it with a model you already use, open [Prompt for a model](https://parergon.ostriumlabs.org/studio/#c=Prompt) in the Studio. Copy the prompt, then paste the reply back to see it drawn, or why it was refused.

| Give it | To |
|---|---|
| `actions: { refund: "Refunds the order. payload: { order }" }` | Let an answer offer it. Without any, buttons are left out of the prompt |
| `policy` | Let images come from your data, when you allow their address |
| `about` | Say who is answering, and how it should sound |
| `today: "2026-06-03"` | Say what day it is, or "last month" means nothing |
| `words: ["/orders/status"]` | Tell the model the words a field holds, so it can filter by them. These words leave your app, so name only fields with a few fixed ones |
| `notes` | Explain a field |
| `suggestions: suggest(data, catalog)` | Offer cards that already fit, for the model to copy |

The first three go to `promptFor`, the rest to `questionFor`. A component of your own is described by the `description` in its definition. Its props are listed when its schema is made with `s`; for Zod or another library, put them in the description.

> ChatGPT and Gemini each wrote 12 questions over messy data, and answered the other's. On the last of two rounds Gemini's 12 passed every check and ChatGPT's 8 did. Told what was wrong, it put 3 of the other 4 right. That is one run of each and not a benchmark. [What was asked, and what went wrong](https://github.com/Kesh3805/parergon/blob/main/docs/prompt-trial.md).

## Read the reply, and ask again

`readPlan` turns the reply into a surface. `checkPlan` says what is wrong with it in words a model can act on, including what the engine would draw and should not: a path that leads nowhere, a field your rows do not have, a filter for `"delayed"` where the data says `"DELAYED"`, cents shown as dollars, dollars added to euros, a day compared with months, or a category charted twice because its rows were not added up. Your server puts the plan in an event, beside the data it looked up:

::code server.ts

Send those lines from a route, and read them with [`follow`](/streaming#connect-your-server).

> Never forward an event a model wrote. `message.start`, `data.patch` and `dataOps` carry data, and Parergon trusts data.

In Next.js, server code cannot read a catalog, because components belong to the browser there. Write the result of `promptFor` to a file with a small Node script when you build, and leave `checkPlan` out: the engine in the browser still refuses a bad plan. This has not been tried in a Next.js app yet.

## From the AI SDK

`fromUIMessage` turns a `UIMessage` from the [AI SDK](https://ai-sdk.dev) into a message. A tool's result is left out unless you name the tool. Those you name are put under `/tools`, by call id. The name of every tool is shown while it runs, and so is the text of its error, so clean error messages before they reach the browser.

::example ai-sdk

It reads the message as it stands, so call it again as the message grows.

## From an A2UI agent

[A2UI](https://github.com/a2ui-project/a2ui) is an open format in which an agent describes an interface. In it, the agent sends the data as well. Here it can still send words, but figures come only from `hostData`:

::example a2ui

For a live agent, use `createA2UISession`: `push` each message, `end` when it finishes, and draw `snapshot()`.

The agent cannot write to `/host`, cannot have host data sent back to it in an event or a link, and cannot draw a masked password field. It can still label a plain text field "Password".

This is part of A2UI 1.0, not all of it. Every one of its 43 official basic examples can be drawn. Input checks, choosing several options, icons, renderer functions and `sendDataModel` are not supported, and `diagnostics` lists whatever was left out of a given answer.
