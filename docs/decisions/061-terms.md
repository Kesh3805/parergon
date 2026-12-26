# 61. An app's own words mean what it says

Accepted, 26 December 2026

**Context.** "Which customers are active?" has one answer in a company, and a model that does not know it picks a sound one. No check of ours can see that: the fields are there, the names are right, the sum is right. And when a doubt is raised and the model sends the same again, that is a repetition and not a second opinion.

**Decision.**

- **`terms`: a word, and what it stands for.** A figure (`of`, `how`), rows that count (`where`), or two or more `readings`. It is written in the parts an ask already has, so there is no second language. [ADR-060](060-ask-in-sql.md) said no metric definitions. That stands for a metrics layer: these are words over one list or table, and who has dbt or Cube opens a view of it.
- **The model writes the word and the engine writes the rest.** What it stands for is put in each time an ask is read, over whatever was there, on the server too. An app that has defined nothing accepts no claim to a definition.
- **A word in the question has to be in the ask.** A word whose fields are missing is not answered with another field.
- **Two meanings are the person's to choose.** The model writes the ask with either, and what is shown is a button for each. What was picked holds for the rest of the conversation: a small model wrote the other one right after. Only a press picks. At first the last answer did too, and "for this question, gross sales" made every later "sales" gross.
- **Whether it matters is said before the choice.** Each meaning is worked out, and one sentence says if another thing comes first. With a figure missing nothing is said, as nobody can know.
- **Both can be shown.** `beside` holds the other word's meaning. The model writes its name alone. It has a chip like any part, so it is taken away like one.
- **The answer says what was used**, from the ask and not from the app's description of it. If the two differ, the reader sees what was worked out.
- **A count that left out what was asked is held back.** All 240 orders are no answer to "how many overdue orders", with a remark or without. The reader may ask for the 240. In the two test sets this would have held none of the 26 single counts.
- **Any other doubt that is left is told.** Where the answer itself does not show it, a sentence says what in the question changed nothing.

**What it does not do.** The word is found as it is written, with its plurals and other names. "Customers who bought lately" may or may not be taken for "active customers". And a definition that is wrong is used faithfully.
