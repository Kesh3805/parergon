# 65. The sentence above an answer can be changed

Accepted, 26 December 2026

**Context.** A strong model that reads a small result needs no help to answer it ([the test](../../experiments/ask-exam/README.md)). What it does not give is an answer that somebody can change without asking again. Until now a reader could take a condition away or press one of up to four suggestions. Changing the figure, the grouping or the month was there only when it happened to be suggested.

**Decision.**

- **Figure, grouping and time are lists above every answer.** Each way is a whole ask made by `editAsk`, the same function that applies a typed follow-up, so a press and a sentence cannot drift apart. The tests press through a report of four changes, work every figure out without the engine, and hold the last one to its typed twin.
- **Only what has an answer is offered**, by trying it, up to 5,000 rows. Over a database none is tried. There, the tests hold every way to the answer the rows give.
- **What one press cannot change is no list.** Ten days are no month, and stay a part to take away. A limit on net sales is no limit on gross sales, so with one there the figure has no list.
- **One press changes one thing.** A way that would lose a part the reader sees, such as a limit or "highest 3", is not offered while that part is there. Another month keeps the day that was left out, typed or pressed. Two dates that are both held to a time have no list, since neither is "the" time.
- **What does not add up is known however its name is written.** The words of a field are shortened before they are looked up, and the list held some of them whole, so "score", "temperature" and "market share" were added up. A price is of one piece when its name says so or a quantity stands beside it. "Shares" of a post and active minutes are counts.
- **What is kept by the month is not said by the week**, whoever asks for it. It put all of January in the week of its first day. This and three of the losses above have tests.
- **The browser's own `select`** lies over the words. It brings the keyboard, a phone's picker and the screen reader with it. Where the browser lets a page draw the open list, ours is round.
- **"By market" is no suggestion any more**, as it stands above the answer. A line for each market still is.

What it costs: 1.9 KB compressed. The limit goes from 45 to 47 KB, on purpose and for this only.

**Not shown.** That anybody finds it or is faster with it. Only trying it with developers can show that.
