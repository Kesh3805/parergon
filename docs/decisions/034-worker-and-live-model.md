# 34. The site moves to a Worker, and the Studio can ask a model

Accepted, 17 December 2026

**Context.** The Studio could only replay recorded answers. A live answer needs a key, and GitHub Pages can keep none: whatever it serves, anyone can read.

**Decision.** One Cloudflare Worker serves the built site and `/api/ask`. The endpoint takes a question and nothing else. The rules, the data's description and the model are fixed on the server, the plan is checked there, and it is asked for once more when it is wrong. A plan that is wrong twice is not sent. The browser draws the figures from its own copy of the data. `@parergon/react` still calls nothing.

**Model.** `gemini-3.5-flash-lite` answered in one to five seconds on the day it was tried, with plans that passed. `gemini-3.8-flash` took 33 to 60 seconds and refused one question in four for load. That is one day and a few questions, not a benchmark.

**What reading the answers found.** Four plans passed the checks and misled: all regions under "missed their target", $0 for March because a day was compared with months, a donut with one category twice, and three regions in one line. The last three are now caught by `checkPlan`. The first needs a field that says how far off the target is, because a pipe cannot compare two fields; the sample data has one, and yours may not.

**Limits.** 6 questions a minute and 30 a day for each address, 400 a day for the site. An address is kept as a salted hash until the day ends.
