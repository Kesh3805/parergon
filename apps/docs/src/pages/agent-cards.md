An assistant that works on its own has more to show than an answer. It has a plan, sources, a run that takes an hour, and a question before it spends money. These {{agents}} cards are for that.

These are examples more than a promise: they work and are tested, but [may move or change](/status) before the core does.

## Your app keeps the record

Each card draws a record your app keeps about its agent. A model names the card and says where the record is. It cannot write "approved", "12 sources" or "finished in 4 seconds", because none of those are its to say.

```json
{ "type": "RunLog", "props": { "data": { "path": "/run" } } }
```

The fields are found by name, as with [business cards](/business-cards). Open a card to see its data.

## Take a pack

::agents

```tsx
import { registryFromCatalog } from "@parergon/react";
import { agentPacks } from "@parergon/react/agents";
import "@parergon/react/styles.css";
import "@parergon/react/extras.css";
import "@parergon/react/packs.css";
import "@parergon/react/agents.css";

const registry = registryFromCatalog(agentPacks.research.catalog);
```

A pack also holds the general components an answer needs. Several fit together: `{ ...agentPacks.work.catalog, ...agentPacks.approvals.catalog }`. Importing one by its own name, such as `researchPack`, keeps the others out of your bundle.

"Adds" is measured: JavaScript, compressed, on top of the built-in catalog. All six together add 17.3 KB, because they share code, and the styles 3.4 KB. None of it is part of Parergon's first load.

## Ask before acting

::example approval

The card shows a request and passes on an answer. **It never allows anything.** Your app receives the answer, checks it again, and does the work or does not. So the card says "Your approval was sent", and shows "Approved" only when your record says so.

A model wrote the plan around the card, so the card does not trust it:

- **Each button carries exactly the id on show and its own word.** Anything else, such as another id, a swapped answer or an added amount, and there are no buttons.
- **All buttons go to one action of yours**, with `{ id, answer }`, and there is always one to decline. Read `answer`. Give the action a `schema` too.
- **Everything in the record is on the card**, also what the card has no place for, such as the path of a file to delete. What your users need not see, leave out of the record.
- **Nothing to press while something that matters is missing.** If the target, amount, currency, effects, reach, risks or undo are withheld or cannot be read, the card says which.
- **A request that changes while it is open has to be read again** before it can be answered. An answer given before the change does not count for it.
- **No button once it is answered or has expired**, by the status you give. The card does not watch the clock: your app decides when a request has run out.

[Insight](/components/insight) and [Memory](/components/memory) ask with the same checks on their buttons, with `accept` or `dismiss`, and `keep` or `forget`. They do not list everything in the record.

Three things the card cannot do for you:

- **Stop another button from naming your action.** The other agent cards take no button, but `Button`, `Form` and most cards do, and a model writes their labels. Give the action a `confirm` that says in your words, from your own record, what is about to be agreed to. Every button then asks that first.
- **Stop a model from writing "this is harmless" beside it.** Put what matters in the record.
- **Know which record is the request.** If your data holds a second record with the same id, a model can point the card at that one.

## What each card says when it does not know

| Card | It works out | It says so when |
|---|---|---|
| [Source](/components/source) | The site an address really leads to | nothing is recorded about what it supports |
| [Citations](/components/citations) | How many sites the sources come from | |
| [Evidence](/components/evidence) | Which claims are disputed, or have fewer than two sources behind them | part of the evidence is withheld, and then it weighs nothing |
| [Brief](/components/brief) | Which findings have no source | a finding names a source that is not in the list |
| [TaskPlan](/components/taskplan) | How many steps are done | a step has no status, or one that cannot be read |
| [RunLog](/components/runlog) | The slowest step, when every step has a time | nothing is recorded about what went into a call, and on a fold when something in it failed or waits |
| [ToolCall](/components/toolcall) | How long it took | part of it is withheld |
| [BackgroundRun](/components/backgroundrun) | How far it is | it does not say when it last reported, or calls itself done too early |
| [Approval](/components/approval) | Nothing | it is not known whether this can be undone or in which currency the amount is, or something that matters is missing |
| [Changes](/components/changes) | What was changed, added and removed, and by how much | a value is withheld, or what was there before is not given |
| [Automation](/components/automation) | How the last runs went | a run could not be read, or which was the last is not certain |
| [EventFeed](/components/eventfeed) | The order across time zones, and what repeats | some times do not say their zone, or cannot be read |
| [Insight](/components/insight) | Nothing | it does not say what it rests on, or part of that is withheld |
| [Memory](/components/memory) | Nothing | it does not say where it was learned |
| [Artifact](/components/artifact) | Nothing | Nothing: what it is given is shown as it is |

Evidence counts sources. It does not judge them: two sources can agree and both be wrong.

## While it runs

Draw the card once, then send `data.patch` events as your agent works. The steps fill in, the bar moves, and the model is not asked again. [Streaming](/streaming) shows how, and the Studio has [an agent that asks before it acts](https://parergon.ostriumlabs.org/studio/#s=agent).

A run says when it last reported, in your app's time. It does not say "2 minutes ago", and it shows no time left, because it would have to guess.

## What goes into a tool

`RunLog` and `ToolCall` show what was sent and what came back, as plain text. A value under a name such as `password`, `secret`, `api_key`, `authorization` or one ending in `token` is replaced with "hidden". It looks inside JSON sent as text, too. That is a net, not a promise: a secret under another name is shown. Leave secrets out of the record.

## Keyboard and screen readers

Every state has a word as well as a colour. Text that scrolls can be reached with the keyboard. Changes are marked as removed and added text, with "Before" and "After" for screen readers. Each card is checked with axe from its example. No one who uses a screen reader every day has tried them yet.

## Not built

There are no cards yet for teams, for handing work from one agent to another, or for an inbox. Runs are a list in order: there is no graph of agents that start other agents.
