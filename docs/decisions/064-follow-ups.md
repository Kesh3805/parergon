# 64. A follow-up keeps its thread

Accepted, 26 December 2026

**Context.** 40 closed conversations, 159 turns, were put to the small model with the frozen build of [ADR-062](062-closed-test-fixes.md)'s test. 11 were right from the first turn to the last. Of the turns lost after a good start, most were not misread questions. The change to the answer took away or kept more than the question said, and nobody noticed.

**Decision.**

- **`drop` takes away what stood there, and not what the same change writes in its place.** `{"drop": ["where"], "where": [February]}` came out with no condition at all. This was a fault of ours.
- **The model is asked once** when a change leaves the answer as it was; drops every condition of several while the question does not say "all"; keeps "those" by finding a new top three; or puts "over 500" on single rows where the page shows sums. It may stand by what it wrote. None of these is changed for it, since each can be meant.
- **Naming the things the last answer listed is no invention.** "Those same three" used to draw "nobody has said Grill".
- **"Is one of nothing" is a condition nobody finished**, and goes back. It found no rows.
- **There are no 526.76 cents.** "Just those over 526.76" on a field in hundredths was held to 526.76 of them, and every row passed. A figure with a fraction is only taken times a hundred there, and a whole one is asked about unless the question says cents.
- **Back in is with the others**: the model is asked once when what was left out is still out, or is all that is left. So it is when only rows without the figure are kept.
- **Clicks add up over two currencies.** Any figure beside a currency was taken for money. One whose name or unit says it is a number of things is not. All others still are, so that an unknown name is refused and not added up.
- **A button that compares keeps the date that was asked about**, "overdue" is not explained by a market that was found, from 10% to an unknown figure is not "nothing changed", and another winner is not claimed while a figure is missing. Each of the four has a test.

**Not shown.** Whether this makes conversations better on questions nobody here has seen. The 40 are used up, and a score on them is no result.
