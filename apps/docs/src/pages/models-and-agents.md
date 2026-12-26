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
| `words: ["/orders/status"]` | Tell the model the words a field holds, so it can filter by them. These words leave your app, so name only fields with a few fixed ones. Write `{ "/orders/status": ["open", "late"] }` to add words no row holds today, so that "none are late" is an answer |
| `notes` | Explain a field |
| `suggestions: suggest(data, catalog)` | Offer cards that already fit, for the model to copy |

The first three go to `promptFor`, the rest to `questionFor`. A component of your own is described by the `description` in its definition. Its props are listed when its schema is made with `s`; for Zod or another library, put them in the description.

> ChatGPT and Gemini each wrote 12 questions over messy data, and answered the other's. On the last of two rounds Gemini's 12 passed every check and ChatGPT's 8 did. Told what was wrong, it put 3 of the other 4 right. That is one run of each and not a benchmark. [What was asked, and what went wrong](https://github.com/Kesh3805/parergon/blob/main/experiments/semantic/prompt-trial.md).

## Read the reply, and ask again

`readPlan` turns the reply into a surface. `checkPlan` says what is wrong with it in words a model can act on, including what the engine would draw and should not: a path that leads nowhere, a field your rows do not have, a filter for `"delayed"` where the data says `"DELAYED"`, cents shown as dollars, dollars added to euros, a day compared with months, or a category charted twice because its rows were not added up.

It also asks whether a figure covers what it says. A sum over part of the rows is turned away unless its label says so, as in "2026 so far", "Recorded sales" or "Owed in USD". So is an average of rates, a sum of rates, and a filter for a word nothing vouches for. Give it the same `words` and `notes` you gave `questionFor`, or it will refuse what they explain.

It cannot read a claim. A card titled "Regions that missed their target" over all the regions passes, so give such rows a field that says it, like `gap`, to filter by.

`answerWith` does all of this around your own model call, `say(rules, turns, signal)`. A plan that breaks a rule goes back once, and is not shown when it is wrong again.

## Have it read again

An answer can pass every check and still miss the question: monthly revenue, when two quarters were to be compared. So `answerWith` gives an answer that passed to a second reader, which did not write it. The reader can object, and the writer then changes the answer or stands by it. A changed answer has to pass the same checks, or the first one stays. If the reader fails or is late, the first one is shown.

- `reading` says what came of it: `"agreed"`, `"changed"`, `"kept"` or `"none"`. `steps` holds every reply and what was found in it.
- `reader` can be another model. `reader: false` leaves it out, and saves one call for each answer, or two when it objects.

> We tried it on 18 questions it had not been made with, three times each, with `gemini-3.5-flash-lite`. Right answers went from 46 to 50 of 54, and none was spoiled. The four were three different questions, and the three false answers got past it each time. It helps a little, and it is not a guarantee. [How it was tried](https://github.com/Kesh3805/parergon/blob/main/experiments/semantic/prompt-trial.md#a-second-reader).

Your server puts the plan in an event, beside the data it looked up:

::code server.ts

Send those lines from a route, and read them with [`follow`](/streaming#connect-your-server).

> Never forward an event a model wrote. `message.start`, `data.patch` and `dataOps` carry data, and Parergon trusts data.

In Next.js, server code cannot read a catalog, because components belong to the browser there. Write the result of `promptFor` to a file with a small Node script when you build, and leave `checkPlan` out: the engine in the browser still refuses a bad plan. This has not been tried in a Next.js app yet. [The example app](https://github.com/Kesh3805/parergon/tree/main/examples/react/ai-sdk) is one Node server and one page.

## From the AI SDK

`fromUIMessage` turns a `UIMessage` from the [AI SDK](https://ai-sdk.dev) into a message. A tool's result is left out unless you name the tool. Those you name are put under `/tools`, by call id. The name of every tool is shown while it runs, and so is the text of its error, so clean error messages before they reach the browser.

::example ai-sdk

`toolDescriptors` finds each call by the name of its tool, so you never write a call id. If a tool is called twice, both results are shown, and the second is numbered. Results of tools you did not trust are never described. In place of `"auto"`, a tool can have [corrections](/automatic#correct-what-it-guessed), with paths from its own output: `{ sales: { "/amt": { unit: "USD" } } }`.

Results with values nested in their rows, as GraphQL sends them, need `readTools(message, tools, onProblem)` in place of `toolDescriptors`. It returns a `message` with the rows opened and its `descriptors`: give both to `ParergonMessage`.

All of them read the message as it stands, so call them again as the message grows.

## From an A2UI agent

[A2UI](https://github.com/a2ui-project/a2ui) is an open format in which an agent describes an interface. In it, the agent sends the data as well. Here it can still send words, but figures come only from `hostData`:

::example a2ui

A2UI's basic catalog covers text, layout and inputs. To let an agent use KPIs, tables, charts and your own components, give it the catalog id `PARERGON_A2UI_CATALOG`, as here. Video and audio become links, and a dialog becomes a section that opens in place.

For a live agent, use `createA2UISession`: `push` each message, `end` when it finishes, and draw `snapshot()`.

The agent cannot write to `/host`, cannot have host data sent back to it in an event or a link, and cannot draw a masked password field. It can still label a plain text field "Password".

This is part of A2UI 1.0, not all of it. Every one of its 43 official basic examples can be drawn. Input checks, choosing several options, icons, renderer functions and `sendDataModel` are not supported, and `diagnostics` lists whatever was left out of a given answer.

## From an AG-UI agent

[AG-UI](https://docs.ag-ui.com) is an open format for the events of a running agent. Make one session for each answer, and give it every event:

```ts
import { createAGUISession } from "@parergon/react/adapters";

const session = createAGUISession({ messageId: "answer-1", trustedTools: ["getRevenue"] });

for await (const event of events) {
  session.push(event);
  draw(session.snapshot().message); // <ParergonMessage message={message} />
}
session.end();
draw(session.snapshot().message); // if the stream was cut off, the answer now says so
```

For a list of events you already have, use `fromAGUI(events, options)`.

As with the AI SDK, a tool's result is left out unless you name the tool. Those you name are read as JSON, or kept as text when they are not JSON, and put under `/tools`, by call id. The agent's server says which tool ran and what it returned, so name a tool only if you trust that server. Tool names are always shown, and so are the messages of tool and run errors.

This is part of AG-UI 1.0, not all of it. It was tested against `@ag-ui/core` 1.0.5:

| Events | What happens |
|---|---|
| `TEXT_MESSAGE_*` | The assistant's text is shown. Other roles are left out |
| `TOOL_CALL_*` | The tool's name and progress are shown. Its arguments are not kept |
| `MESSAGES_SNAPSHOT` | What follows the last user message replaces the answer so far |
| `RUN_STARTED`, `RUN_FINISHED`, `RUN_ERROR` | Set whether the answer is still coming, complete or failed |
| `STATE_SNAPSHOT`, `STATE_DELTA` | Left out, unless you set `trustState: true`. Then the state is data under `/state` |
| `REASONING_*`, `ACTIVITY_*`, `STEP_*`, `SUBAGENT_*`, `CUSTOM`, `RAW` | Ignored |

Leave `trustState` off if a model can write to the agent's state: its figures would count as your data. State starts empty here, so if you sent the agent some, have it send a `STATE_SNAPSHOT` first.

A subagent's text and tools are shown with the rest, without saying whose they are. A run that was cancelled is marked as an answer that stopped early. One that waits for a person ends as a complete answer with a warning in `diagnostics`, and asking the person is up to you. `diagnostics` also lists every type of event that was ignored, and whatever was refused.

Nothing in a `CUSTOM` event is drawn, even if it holds a Parergon surface. If your own server put one there, take it out yourself and check it before you use it.
