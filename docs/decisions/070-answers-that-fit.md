# 70. Answers that fit where they stand

Accepted, 27 December 2026

**Context.** Forty results from live servers of the Model Context Protocol, 46 of the 47 usable ones we found, picked by a seed and not seen before, were drawn by four small apps. Nine judges, all of one model and not told which was which, compared the pictures. `ToolAnswer` put in from six lines of the docs was preferred to a coding agent's own page for such results in 7 of 40, and to a plain table view in 4 of 40. In one case it misled: a yen sign on a rate and on a number of decimals. An agent that had Parergon and the skill wrote its own components for all but one case, and lost to the agent without in 27 of 40.

We had said that results nobody has seen are what this is for. On that evidence they are not, and we do not say it.

The causes were plain in the pictures: columns past the right edge, texts set as one run to the right, a code taken for a currency, errors that looked like data, and cards inside the app's own bubble.

Then a small chat bot that showed only Markdown was given charts, by four fresh agents of one model with the same task. Two wrote the charts, two put in `ToolAnswer` with the skill:

| | Time | Tokens | Own code |
|---|---|---|---|
| By hand | 129 s and 247 s | 83k and 95k | about 245 and 300 lines |
| With Parergon | 332 s and 231 s | 95k and 92k | about 15 and 10 lines, no CSS |

Two earlier runs with Parergon do not count: they were served an old package by our mistake. One finished, in 555 s and 111k tokens; the other was stopped.

Parergon added about 107 KB of compressed script and 31 KB of CSS, the charts by hand 2 to 3 KB. Three judges, not told which was which, all put both bots made by hand above both with Parergon. Three tools added later were drawn by neither bot made by hand. With Parergon they are drawn with no change where every result is passed on, and after a name is added where, as the skill advises, the results to draw are named. One of the three, a parcel, first came out as "3 events could not be read", and was put right for this.

The judges' reasons: a spike in the middle of a week that the headline did not mention, "All columns" as a heading, names cut under the bars on a phone.

**Decision.**

- **Rows whose columns do not fit are laid out one by one,** each field under its name, and headed by a name where the first field is an id. It is measured, not guessed, and goes back when there is room. Rows with a text in them are always so. More than forty rows, or a table of figures, stay a table and scroll.
- **A text keeps its lines and goes under its name.** A long list has an item on each line.
- **A code names a currency only under a heading of amounts.** `inverse_rates.JPY` is not yen.
- **An error sent as data stands over the rest, as an error.** A status of "failed" alone is not one, since it may be what was asked for.
- **Known statuses are pills.** A state may be Ohio, so only words that can only be a status.
- **Counts are grouped:** 1,204 orders. Other whole numbers stay as they came, as before.
- **In a chat bubble the answer has no cards of its own.** It looks for a rounded box close round it, on which its words can be read. `flat` decides it instead. A finished card, such as a receipt, keeps its frame.
- **The one stylesheet of `ToolAnswer` is made heavier than rules like `.bubble td`,** all of it alike, when it is built.
- **A finished card has to be able to read its rows.** A parcel whose events had a `description` said "Not known where it is".
- **A line says what its latest value leaves out:** "Highest 655 ms, Nov 26". It is the value furthest from the middle one, and is said only when it stands alone and is not the latest.
- **Rows with a status and another word or date about them are a table.** Invoices are looked up, not compared by amount. Both agents had to ask for that.
- **A heading says what is compared:** "Sales by region", not "Regions". The table under it is "Every region".
- **A percentile in milliseconds is a time:** "P95 time", not "P95".
- **Names under bars stand closer together before any of them is cut.**

**After these.** The same two bots by hand, bot c drawn again, and `ToolAnswer` put in with three lines and nothing set but `amounts`, before three new judges: both made by hand still first, with all three. (The last change above came after this.) What they miss now is judgement: a total that leaves the draft out, overdue first, the change since October. Those say what the figures mean, and nothing in the data does. We leave them to the app and its model.

So what may be said is: far less code of your own, and at most a name to add for the next tool. Not that it is faster to put in, that it saves tokens, or that it looks better than what a good agent writes for tools it knows.

**What it costs.** About 1.2 KB compressed. The limit for everything the React package exports goes from 46 to 47.5 KB, for ask from 47.75 to 48, and for everything core exports from 50 to 50.5.
