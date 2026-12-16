# Trying the prompt on real models

Three small trials, all on 17 Dec 2026. None is a benchmark: each is one run, over made-up data, and the checks grew as the trials went on.

## Claude Haiku, sixteen questions

17 Dec 2026. Claude Haiku, run as an agent inside Claude Code with nothing but the text `promptFor` and `questionFor` wrote. It is a first look, not a benchmark: sixteen questions, one run, one model, written by the people who wrote the prompt.

**What was asked.** Four questions with the shop pack, three each with travel and money, two with support, and four with the built-in catalog. Among them: figures that are not in the data ("How many backpacks did we sell last year?"), a request for "just the number", fields with names no card knows (`amount_due`), a request to act, and a question with no data behind it. Data was made up.

**What came back.** A reply counts as accepted when `readPlan` reads it and `checkPlan` finds nothing: no refusal, no path or field that is not there.

| | Accepted first time |
|---|---|
| First wording, 16 questions | 15 |
| Second wording, the 3 questions worth asking again | 3 |

No reply held a figure from the data or a made-up one. The question about sales that were not recorded was answered in words, and the balance was shown as a bound figure.

**What went wrong.**

- One reply used `Uptime`, which was not in that prompt. Two agents had answered eight questions each, and that agent had seen `Uptime` in an earlier one. Asked again on its own, the model did not use it. The other thirteen were not asked again, so they carry the same doubt.
- One gave up on averages by team, which a pipe cannot work out without knowing the teams' names. The prompt told it to say so and show nothing. It now says to show the rows and say what is missing.
- One told the reader about "the Verdict below". The prompt now says not to name components.

## ChatGPT and Gemini, our questions

Both in their web chats, all questions in one message and one chat, so an answer could lean on the one before. The models are whatever those pages served that day.

| | Questions | ChatGPT | Gemini |
|---|---|---|---|
| First wording | 10 | 9 | 9 |
| With `Derived`, `Groups` and today's date | 15 | 14 | 15 |

The ten are among the fifteen. ChatGPT first scored 15: a ranking by a ticket's reference had passed, and a check for fields that hold no numbers was added because of it. Before `Derived` and `Groups`, "how many seats are left" and "May against April" got a hedge in place of a figure. They are there because both models asked for them.

## Each other's questions

Our questions were kind, so each model wrote twelve over data of its own choosing, told to make them hard: a battery storage operator, and a freight hub. They held records inside records, cents, ratios, two currencies, words in capitals, an unfinished month, a question in another language and a request to act. Each then answered the other's.

| | ChatGPT, freight | Gemini, batteries |
|---|---|---|
| First round, by the checks of the time | 11 | 12 |
| The same replies, after reading them by hand and adding checks | 6 | 5 |
| Second round, new wording, all the checks | 8 | 12 |
| After one `retryFor` | 11 | not needed |

**What the first round passed and should not have.**

- A filter for `"delayed"` where the data says `"DELAYED"`. The card said no loads were late, and two were.
- A ratio of 0.9 with the unit `"%"`, drawn as 0.9%.
- Cents with the unit "cents": true, and no use to anyone.
- A December average over a list that held six days.

**What the second round passed at first.** A US dollar sign on amounts in Canadian dollars. The check for that came after, and the figures above include it.

**What is still open.** The last answer ChatGPT was asked to mend lost a bracket. Another was mended into something that passes and answers less well: asked for loads by status, it drew the value of the US dollar loads alone. An average of rates still counts a small day as much as a large one. The prompt asks the model to say so, and nothing checks that it does. A word the data does not have in any spelling is taken as a true "none".

**Not tried.** Other providers, either model through its API, one question to a chat, long conversations, or hostile data.
