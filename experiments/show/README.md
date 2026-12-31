# Show

Can any MCP server get an interface in Claude, ChatGPT and other chat apps, with the server unchanged and no figure written by a model?

`front.mjs` stands in front of a server that already exists. Every tool goes through as it is. One tool is added, `show`. The assistant calls it for the result its answer rests on, and says what to show: a grouping, a filter, an order. It passes no rows. The figures are worked out from the result the front has kept, and the person can change the answer where it stands, with no model asked.

## The test, fixed on 30 December 2026 before anything was built

Three ways to answer the same 20 tasks, each three times:

| | |
|---|---|
| A | The assistant's own text |
| B | A tool that draws the rows the model passes to it, with the same components |
| C | `show` |

Four tasks each: tables with an order or a filter; charts and sums; the same tool called several times with other arguments; answers that need only words; results that are partial, empty or not the answer. Twelve should be shown and eight should not. What is right is written down before the first run.

| C has to reach | |
|---|---|
| Figures shown that are not in the data, or not what it gives | 0 |
| Drawn from another call than the one meant | 0 |
| Shown rightly when it should be | 65 of 72 with two models, 33 of 36 with one |
| Shown when it should not be | at most 2 of 48 with two models, 1 of 24 with one |
| Output tokens, median, against B | at most 65% |
| Output tokens, median, against A | at most 125% |
| Time, median, against B | at most 110% |
| Time, median, against A | at most 130% |

Tries again, arguments and the closing words are counted. If B makes no mistake in a figure either, we claim nothing about figures being safer. Passing says that it works. It does not say that people prefer it or would pay for it.

With one maker's models only, the result is called that and no more.

## The result, 31 December 2026: it did not pass

180 runs with one model, Claude Sonnet 5, on the tool as it is in commit 9a1ddf0. Two of the eight limits were missed.

| | A, text | B, rows from the model | C, `show` | C's limit | |
|---|---|---|---|---|---|
| Wrong figures drawn | | 0 | 0 | 0 | met |
| Drawn from the wrong call | | 0 | 0 | 0 | met |
| Shown rightly | | 36 of 36 | 36 of 36 | 33 | met |
| Shown when it should not be | | 3 of 24 | 3 of 24 | 1 | **missed** |
| Output tokens, median | 372 | 503 | 401.5 | 65% of B | **missed, 80%** |
| | | | | 125% of A | met, 108% |
| Time, median | 6.3 s | 7.8 s | 6.7 s | 110% of B | met, 86% |
| | | | | 130% of A | met, 107% |
| Runs with a wrong figure or answer in the words, by hand | 1 | 1 | 3 | none was set | |
| Input tokens, median | 5,881 | 9,532 | 13,167 | none was set | |

What it says:

- **Nothing about safer figures may be claimed.** B drew every figure rightly too, and the words beside `show` held more mistakes than the words beside B. The numbers are small, and only figures that a script could not trace were read by hand, so a right figure given to the wrong name can have been missed.
- **All three needless ones are one task**, the best seller of a list that is only partly there. B did the same.
- **On the twelve tasks that should be shown**, which was not a measure set beforehand, `show` took 7.9 s against 9.4 for B and 11.8 for A, and wrote 470 tokens against 646 and 649. That is a lead for a next test and not a result.
- `show` makes the assistant read more. Its input was the largest.

What was changed on the way:

- **Six of the tasks were run first, and the tool was changed after them.** The assistant had made up two figures, 2,712 for 3,312.62 and 2,942 for 2,342.08, because the tool said it would be told every figure and it was told two. Now it is told all that are drawn. It also refused the names that a chat app gives tools. Those runs are not counted. On the fourteen tasks not seen before, output was 340.5 tokens against 474.5 for B, 72%, and none was shown needlessly.
- **Two things in the score were changed after a run.** Figures in the words are looked at, in every arm, since the first six. Capital letters no longer count, since the full run: they had made three right drawings of B wrong.

The runs with their scores are in `bench/result.json`.

## What was seen before the test

- **Tools and results go through unchanged.** `pnpm --filter @parergon/show test` compares every tool and result of a small server with and without the front.
- **Eight public servers that know nothing of this were connected by address.** On seven of them one result was tried. One was refused for an ask that was too strictly checked, and drew after the change below. The eighth answered with an error, and nothing was shown.
- **One agent, eight questions, on the small server.** Told of the tools and not of what we hoped for, it used `show` for four, pointed at the right call each time, and answered the rest in words. It passed no rows. This is one agent on data we wrote.
- **The page was opened with the official bridge, in a frame that may load nothing.** It has not been opened in Claude, ChatGPT or any other chat app.

What the pictures of real results taught, before the test:

- A result laid out whole is what lost our earlier trials, and it did here: twenty fields for each book, addresses of pictures, "Ak" for AK. With the assistant's choice of fields, or an ask, the same results are short and clear. So the tool asks for one of the two.
- An ask is held against the data and not against the question. "Nobody said five" refused a good answer. The person sees each part above the answer and can take it away.
- Nine or more names with a number each are a list, so that they can be put in order.
- A long result is folded.

Known limits: servers that need a sign-in are not reached by address, one ask uses one result, and some chat apps are reported to drop parts of a result. The page is 1.6 MB, before compression.

## To try it

```bash
pnpm --filter @parergon/show build
node experiments/show/front.mjs https://racecalendar.app/mcp
```

A chat app starts it as it would start the server itself: `node`, then the path of `front.mjs`, then the command or the address of the server.
