# How ChatGPT lays out twenty ordinary answers, and what Parergon does with the same content

24 December 2026. We asked ChatGPT twenty everyday questions, one at a time, on its cheapest listed model (GPT-6 Luna, light effort), and wrote down how each answer was arranged. Then we gave Parergon the same kind of content: a sentence or two, and a result shaped as a tool would return it. No layout was written by hand.

This is about arrangement. No branding, icon, wording or picture of ChatGPT was taken. The words and figures in our versions are our own samples.

To see every answer before and now, at 390, 768 and 1440 px, light and dark:

```sh
pnpm --filter @parergon/react... build
pnpm --filter @parergon/layouts dev
```

## In short

- **ChatGPT drew no cards for any of the twenty.** It used words, tables, lists, and one bar chart, when asked for a chart. What makes its answers read well is order and choice of form.
- **It was better than us at the whole answer.** The sentence that answers comes first. Each part appears once, in one form. Words in a table wrap.
- **We were better at figures.** It gave no chart for a year of a stock, for eight years of mortgage rates or for a week of weather. It never used the width of a wide screen.
- **So we changed the order and the choice of form**, in the rules that lay out any data. No component type was added (decisions [49](../../docs/decisions/049-what-parergon-is.md), [53](../../docs/decisions/053-support-and-freeze.md) and [57](../../docs/decisions/057-whole-answer-layout.md)).

## The twenty

"Before" is commit `d436db8`. Each picture is Parergon at 390 px, before on the left and now on the right.

| Question | What ChatGPT did | Why it works, or does not | Parergon before | Now, and the gap left |
|---|---|---|---|---|
| Compare three phones for photos | A verdict in bold, a table of three columns, then who should choose which | The answer is over in one line; the table is there to check it. It then says the ranking twice | Table first, with its last column off the edge; the verdict under it. [Picture](shots/phones.jpg) | Verdict, then a table that fits. Same shape |
| Weather this week | One paragraph of three lines, ranges in bold | Quick to read, but no day can be looked up | Latitude and time zone first; the words last, 1,300 px down. [Picture](shots/weather.jpg) | Words, two charts, the days, then the place. We say more. Three views of seven days is still a lot on a phone |
| A stock over a year | Two short paragraphs, the change in bold | A year of prices with no line to look at | A facts card, then figures, then the prices twice. [Picture](shots/stock.jpg) | Words, figures, one line, facts at the side. Ahead. Labels read "Quote: price" |
| League table and fixtures | A line saying as of when, a table with figures to the right, fixtures under a heading for each day | Two shapes for two things; a day is said once | Both tables cut off at the right, the date repeated on every fixture, the answer last. [Picture](shots/league.jpg) | Two tables, side by side when wide, days as headings. On a phone the last column of the league table touches the edge |
| Three days in Kyoto | A heading for each day, bullets that start with the time of day in bold, then what to book first | You read the day you are in | One table with "Day 1" on three rows and the plans cut off. [Picture](shots/trip.jpg) | A heading for each day, plans in full. Its prose is warmer than a table |
| Thai green curry | Time in bold, ingredients as bullets, a numbered method | You can cook from it. No way to change servings | Steps 1 to 5 drawn as five bars, a facts card first. [Picture](shots/recipe.jpg) | Ingredients beside the method, facts at the side. Steps are rows of a table, not a numbered list |
| Change an inner tube | What you need, then seven numbered steps with a bold title each | The eye finds its place again with dirty hands. Some steps sat under the wrong heading | Steps 1 to 5 as bars, then a table of the same rows cut off. [Picture](shots/tube.jpg) | Every step in full. A true numbered list would read better |
| Rent or buy for four years | Which way it leans in bold, prose, bullets, limits. No table | It takes a side, and says what would change it | The table, and the answer under it. [Picture](shots/rent.jpg) | The answer, then both costs with a total. Ahead on figures; it is ahead on the reasoning |
| History of Apollo | Two columns, date and milestone; "In short" at the end | Dates line up. The summary would be better first | Table cut off at the right. [Picture](shots/apollo.jpg) | Summary first, all three columns wrap. Same shape |
| Museums in Berlin | Five bullets: name in bold, "best for", then "My pick" | Easy to choose from. No hours or prices | "Count 4", then bars of the entry price, then a table of the same rows cut off. [Picture](shots/museums.jpg) | The pick, then one table. On a phone the rating scrolls out of view. No pictures in either |
| Who was Hedy Lamarr | Two paragraphs | Plain on purpose | The facts, then the words. [Picture](shots/person.jpg) | Words, then a small list of facts |
| A monthly budget | What it assumes, then two columns with a total | You can add it up | The total looked like one more row, and two columns stretched across 1440 px. [Picture](shots/budget.jpg) | The total stands apart; the table is as wide as it needs to be |
| "Make rent $1,900" | The whole table again | Nothing says which rows changed. You compare by memory | The same. [Picture](shots/budget-rent.jpg) | **The same. Not solved** |
| World population, as a chart | A claim, then bars | The chart proves the sentence | Chart, then claim. [Picture](shots/population.jpg) | Claim, then a line that can be read point by point |
| A weekend in Porto: weather, sights, cost | Weather in the first paragraph, a heading for the plan, a heading and table for the cost | Each part has the form that suits it, with words between | Facts, bars and tables in the order of the data; the answer last. [Picture](shots/weekend.jpg) | Answer, sights beside costs, climate at the side. **No words between the parts** |
| Three electric cars | The winner on each measure in bold, one table, how to read it | One table holds the whole comparison | Bars of the price alone, then the table again. [Picture](shots/cars.jpg) | The winner, then one table. On a phone its notes scroll out of view |
| "Drop the BMW, running costs" | The answer, three bullets, a verdict. The table is not repeated | A follow-up answers only what was asked | The bars, named by raw fields, and the answer under them. [Picture](shots/cars-run.jpg) | The answer, then the bars with proper names |
| Tell me about Spotify | A paragraph, then a heading for each side of the business | You can stop after the first paragraph | A facts card first. [Picture](shots/company.jpg) | Words, two figures, the trend, facts at the side |
| Height of Everest | One sentence | One fact needs one sentence | A card as wide as the page. [Picture](shots/everest.jpg) | The sentence, then a small figure. **The figure says it again: the sentence alone would do** |
| Mortgage rates since 2019 | A summary in bold, a table of eight rows, two paragraphs | A trend you have to read as a list | The line, and the summary under it. [Picture](shots/mortgage.jpg) | The summary, then the line. Ahead |

## Principles, by how much they improved our answers

1. **The sentence that answers comes first.** All twenty of ours had it last. Now the first paragraph leads, and facts such as a time zone stand at the side or come last.
2. **One form for each part.** No bars of one measure over a table that has it too. No bars for step numbers. Four of the twenty lost a second copy of the same rows.
3. **A comparison is one table you can read.** Names in bold, words that wrap, figures to the right, the total apart. At 390 px, nine of the twenty had a table cut off at the right, some by more than its own width. Three still do, by 14 to 68 px, and scroll.
4. **Say what rows share once.** A day becomes a heading over its rows.
5. **Use the width, then give it up.** Support stands beside the answer from 880 px and goes under it on a phone. ChatGPT keeps a column of 640 to 768 px at any width. This one is ours. At 1440 px, before above and now below: [a recipe](shots/recipe-wide.jpg), [a stock](shots/stock-wide.jpg), and [the stock in dark](shots/stock-wide-dark.jpg).
6. **Plain stays plain.** One figure is small. Two columns do not cross a wide screen.
7. **A follow-up says what changed.** Neither does this. Not built.

1 to 6 are built, for any data, and are on by default in automatic mode. [`layouts.test.ts`](../../packages/core/test/layouts.test.ts) holds the rules to it. For answers a model plans, the [prompt](../../packages/react/src/prompt.ts) now offers the grid with a leading part and tables with headings, and says that a comparison on several measures is one table.

## Where ChatGPT is still better

- **Words between the parts.** In a mixed answer it introduces each part. Ours has one paragraph before and the rest after, because text and data arrive apart and nothing says which sentence belongs to which data.
- **Numbered steps.** Ours are rows in a table.
- **Knowing when words are enough.** It gave Everest one sentence. We still draw what the tool returned.
- **Judgement in the words.** Its caveats and picks come from the model. Ours depend on the model an app uses.

## Cases for later, not built

No new component types are allowed for now, so these are written down only.

| Case | What it would take |
|---|---|
| Numbered steps | `Steps` exists and is not one of the twelve types automatic mode may choose. It shows how far a process is, not a method to follow |
| A history with a sentence for each date | `Timeline` has no place for the sentence |
| What changed after a follow-up | Two results compared by key, and a mark on the cells that differ |
| A paragraph for each part | A way for a model to tie a paragraph to a descriptor |
| A list of plain words, such as `["levers", "pump"]` | Left out today, and reported |
| Units in names we do not read | `typical_high_c` reads "Typical high c", and `height_m` reads "Height m". A fix sets them; a guess could be wrong |

## What this does not show

- Twenty questions, asked once, on one day, on one model. Another run may differ. ChatGPT can draw cards for some topics; none appeared here.
- Our words and data were written by us, after seeing how it answers. The order of the words is a model's choice in a real app.
- No reader was asked which answer they prefer.
