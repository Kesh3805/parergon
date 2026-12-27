# 69. One line for one tool result, and a skill that puts it in

Accepted, 27 December 2026

**Context.** Most apps will be connected to Parergon by a coding agent. Showing a tool result took an adapter, a list of trusted tools, `readTools`, descriptors and a provider, and still gave an order as a table: the finished cards were there, and only a model or a developer could choose one.

**Decision.**

- **`ToolAnswer` takes a result and draws it.** Angular has `<parergon-tool-answer>`. It needs no provider and one stylesheet.
- **A result becomes a finished card only as a whole, and only with proof.** An app's user has a name and a date, as a support case does. So each card names a field that tells its kind from others, such as a total for a receipt. The rest of the record stays under "All fields".
- **Whole amounts of money make no receipt until `amounts` says what they are in.** A large, tidy receipt that is wrong a hundred times over is worse than a table.
- **Trust stays where the app chooses the tool.** There is no list of names in the component, and it is not to be put round every message.
- **`inspectResult` is what the component itself uses**, so what a test or an agent reads is what is drawn.
- **One skill, `skills/parergon`,** copied into both packages when they are built, so it goes with the installed version.
- **A preliminary output of the AI SDK is not a finished one.** The adapter took it for one.

- **What an app says of its money reaches every amount that the card shows.** A trial agent followed the skill, and an order of $98.00 came out as $9,800 with no warning: the receipt knew `ccy` and `delivery`, and the reader of the data did not. Now they are one, and an amount nobody can divide means no card and a problem.
- **An app's rules for plain elements stop at our parts.** `section { padding: 16px }` went through every card. On a harsh test page such rules changed 692 of 1,298 elements, and now none.

**Not built.** A command that sets up an app, and a copy of the skill on our site. The skill calls no script.

**Not shown.** That this saves an agent any work. Eight fresh agents, all of one model, put results into three small apps: five with this skill, three with anything but Parergon.

| App | Without Parergon | With the skill | With it again, after fixes |
|---|---|---|---|
| Shop, React | 223 s, 86,000 tokens | 321 s, 119,000 | 384 s, 125,000 |
| Support desk, Angular | 370 s, 99,000 | 316 s, 115,000 | 427 s, 118,000 |
| Clinic, React, not seen before the fixes | 284 s, 115,000 | | 644 s, 144,000 |

With the skill they wrote less code of their own, about 90 to 155 lines with tests against 240 to 300. They were not faster, and used more tokens. The clinic's money was in fields and a currency that we could not read, and the agent had to divide it itself. No wrong figure was left on any page, because the agents looked. The faults they met are fixed: the two above, a label that undid `amounts`, `amounts` that reached nothing and said nothing (now `no-amounts`), a parcel with no events that said "Not sent yet", and €642 beside €1,284.50.

**Known limits.** Currencies with 1000 parts are not divided. Dates and amounts are written as in the United States. The clinic went from 70 KB to 176 KB of compressed main script, by its agent's own count.
