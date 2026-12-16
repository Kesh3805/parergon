# Trying the prompt on a small model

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

**Not tried.** Other models, other providers, long conversations, languages other than English, hostile data, or the second try that `retryFor` asks for.
