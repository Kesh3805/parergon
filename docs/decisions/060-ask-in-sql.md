# 60. The same ask, answered where the data is

Accepted, 26 December 2026

**Context.** [ADR-059](059-ask.md) needs the rows: on the server to answer, and in the page to change the answer. That ends at some tens of thousands. Real tables are larger, and belong to more than one customer.

**Decision.** `@parergon/core/ask/sql`. An app declares a table, and `openTable` answers asks over it in PostgreSQL or SQLite.

- **The database puts rows together, and nothing else.** It gives counts and sums for each group, and how many rows had no figure. What follows (missing figures, conditions, shares, order, ties, unfinished months, the sentence, the interface) is the code that rows go through, `settle`. There is one set of rules and not two.
- **One statement for an answer.** The whole, its groups and the days there are come back together. With one each, a sale between two of them made a share of 200%.
- **An ask is a question and never a permission.** It holds no SQL. Columns are the declared ones, under names of our own inside the statement, and values are parameters. `only` is the app's, is applied innermost, is copied when the table is opened, and may not be empty. A press in the browser sends its ask to the server, where it is checked like any other.
- **`compile` is a pure function**, so a statement can be read and tested without a database.
- **No joins and no metric definitions.** Teams that have those keep them in dbt, Cube or a view. We answer over what those give, and do not ask for the definitions a second time.

**How it is held to the rows.** Random asks over random tables, with missing dates, names with quotes, room round names, nothing where a figure belongs, and another customer's rows beside them. The answers over the rows, SQLite and PostgreSQL (PGlite) have to be the same. Three of the faults it found were in the code for rows, and not in the statements.

**What a review found in it.** Ten faults, three of them about whose rows are shown: SQLite reads `FALSE` as a column when a table has one called so; it gets 42 from the driver as 42.0, which is another customer to a column of text; and an empty `only` was everything. All ten were fixed at the cause, and each has a test.

**Names are compared as text without the room round them**, as they are in rows. An index on a plain name column is then not used for a condition on it. Conditions on days and `only` do use theirs. The right answer comes first.

**Not covered.** Single rows, medians, lengths of time (added later: [ADR-063](063-everyday-questions.md)), a question inside a question, and other databases. What someone can work out from the difference between two totals is for the app to prevent, and the docs say so.
