# Trying the prompt on real models

Three small trials, one fixed set of questions and one trial of a second reader, all on 17 Dec 2026. None is a benchmark: each is one run, over made-up data, and the checks grew as the trials went on.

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

**What is still open.** The last answer ChatGPT was asked to mend lost a bracket. Another was mended into something that passes and answers less well: asked for loads by status, it drew the value of the US dollar loads alone. The other two faults open at the time, averages of rates and words the data does not have, are checked now.

## The same 24 questions for every model

The trials above changed with each round, so their figures cannot be compared. [`tests/semantic`](../tests/semantic) holds 24 questions that stay put, each aimed at one way to be wrong: an unknown word, half a year, two currencies, rates, gaps in the rows, a chart that repeats a name. The finished page is read, not the plan, so an answer that draws well and is false counts as false.

Gemini was asked through its API, one question at a time, and told once what was wrong. ChatGPT was asked in its web chat, all 24 in one message and with no second try, so its row is not like the others.

| | Let through | Right | Let through, and half an answer | Let through, and wrong | Turned away |
|---|---|---|---|---|---|
| `gemini-3.5-flash-lite` | 22 | 19 | 2 | 1 | 2 |
| `gemini-flash-lite-latest` | 24 | 21 | 2 | 1 | 0 |
| ChatGPT, web chat, first try only | 18 | 18 | 0 | 0 | 6 |

Without the second try, 12 and 9 of Gemini's answers were let through. The wrong one is the same for both: the average of monthly averages, $66.67, where revenue divided by orders gives $61.70. Its label says "unweighted", which is true, and it is still not what was asked.

**These figures are kind.** The check was mended after reading these very questions, so they show that known mistakes are caught, not how many unknown ones there are. Before that, the first run of `gemini-3.5-flash-lite` had 17 right and let six through that were wrong or incomplete. Between mends, full runs of that model gave 20, 17 and 19 right. One run says little.

**What reading the replies changed.**

- Dollars of two countries were added up when no unit was given.
- Conversion rates of three channels were added up to 34%.
- Half a year was called "2026 revenue", with no filter to give it away.
- A correct division was refused, and so was "Canadian loads", which names its currency.
- Our own prompt gave "Average of the daily rates" as an example, and a model put it on order values. It now asks for the word "unweighted".

Every reply is in `tests/semantic/results`, so the scores can be worked out again.

## A second reader

Some answers pass every check and still miss the question. A second reader is the same model, told that it did not write the answer and to say only what is wrong with it. The writer then changes the answer or stands by it, and a change must pass the same checks.

**How it was tried.** Its words were written with the 24 questions above, and changed once. Then 18 new questions about the Studio's sample shop were written, with right answers checked by hand, and [the rule was committed](https://github.com/Kesh3805/parergon/commit/b05c926) before any was asked: it ships if it puts right at least twice as many answers as it spoils, at least two in all, and lets through no more false ones. Each question was asked three times. The same answer is scored before and after.

| `gemini-3.5-flash-lite`, 54 answers | Right | Half an answer | Wrong |
|---|---|---|---|
| After the checks | 46 | 5 | 3 |
| After the second reader too | 50 | 1 | 3 |

It put four right and spoiled none, so it ships. It spoke up 11 times. Read by hand: four were the answers it put right, three made a right answer better, such as growth worked out where a chart had left it to the reader, and four times the writer stood by its answer, rightly.

**What this does not show.**

- The four are three different questions, one of them twice. With so few, chance could give four out of four about one time in eight.
- The writer was never asked to look again without an objection. Some of the gain may come from a second try and not from the reader.
- It missed all three wrong answers. They were one question, "How much profit did we make?", answered with revenue less refunds and called profit. The sample data now says that it holds no costs. The question keeps its old notes, so the fault stays counted.
- The questions, the answers to them and the rule are ours.
- On the 24 questions, the reader put one of 37 right and spoiled none in the first run, and changed nothing in the second. The first run lost 11 questions to a busy server, and its replies were not kept.
- These runs used the script's own copy of the loop. The loop in the package has the same words and steps, and its own tests. It has answered eight questions from the real model, two of them cut off by a limit, and has not been put through these questions: the day's calls were used up.

**What it costs.** One more call for each answer, and two when it objects. The key behind the Studio allows 15 calls a minute and 500 a day, so there up to three answers a minute are read twice, among the first 60 of a day. The rest are shown after the checks alone.

**Not tried.** A different model as the reader, other providers, larger models through an API, long conversations, hostile data, or questions written by someone outside the project.
