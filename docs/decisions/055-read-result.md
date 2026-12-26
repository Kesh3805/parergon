# 55. One call from a result to an answer, and no silence

Accepted, 24 December 2026

**Context.** An app had to know to call `tidy` before `describeData`, and to give the opened data, not the result, to the renderer. One that did not know got an answer about a GraphQL connection's paging, and nothing about its rows. One date in another format turned a chart into a table, and nothing said why.

**Decision.** `readResult(result)` opens, describes and reports, and returns the data and the descriptors that belong together. `readTools` does it for the tool results in a message. `tidy` and `describeData` stay as they were for whoever wants the steps. Problems come through one `onProblem`, with a path and a reason: a stray date has its row in the path.

**A stray date is not guessed.** "03/04/2026" is two different days to two readers. The table keeps every row, and the developer is told which value it was.

**Checked.** Six results, with each of the 128 ways to connect the seven optional components of `createAnswer`: every value in the result is in the answer, and an empty value stays apart from a zero.

**Why a table.** `reasons` lists where a line or bars were turned away, each with a code. It is written down in the branch that decides, so it cannot disagree with what is drawn, and a fuzz test holds it to that.

**Not built.** An inspector that shows this beside an answer. Names suggested by a model are not taken either: a right figure under a wrong name is still wrong.
