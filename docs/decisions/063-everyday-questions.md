# 63. Everyday questions, asked of a real model

Accepted, 26 December 2026

**Context.** The tests hold asks that somebody wrote down. Twenty questions a shop owner might type, put to a small model over rows and over a database, found faults that a review of the code had not.

**Decision.**

- **An average is of the rows that have a figure.** One row without a rating made "average rating" unknown, the most common fault in 29 questions about tickets, customers and equipment. An average, a median, a highest and a lowest now leave such rows out and say how many: "120 of the 161 tickets have no rating, and are not in this." A total still is not known when a part of it is missing, as a total that is short is wrong and an average of what there is has a plain meaning.
- **What has no date is in no stretch of time.** A customer who never cancelled made "how many cancelled this year" unknown, and was left out of "what percentage cancelled this year". Such a row does not match, and the answer says how many there are.
- **Lengths of time work over a database, and count until today.** `{"minus": ["closed_on", "opened_on"]}` was refused there. `{"minus": ["today", "opened_on"]}` is how old something is, to the day. A time without a zone is read as it is written: it used to take the zone of the machine.
- **"An hour" is 60 on a field in minutes.** No digit stood in the question, so the limit was taken for an invented one and refused.
- **Stock counted twice in a day is not twice the stock.** Over a database the check for this compared days. It compares the moment, as rows do.
- **The share of one thing is of everything there is.** "What share comes from the app" was kept to the app's rows, and came to 100%. A condition on the field that is shared out now says whose share is shown.
- **A stretch that has only begun does not quietly win.** The worst month was the one that was a day old. It is still named, with how far it goes, and so is the lowest that counts in full.
- **A quarter with no year is the last one there was**, as a month is.
- **A defined word can be one side of a ratio.** "Refunds as a share of sales" asks which sales, and both buttons keep the refunds.
- **"What is behind that" is about the change on the page.** An ask that leaves the change out is sent back once.
- **A figure a model put together is told**: "Net sales: amount less refund." The reader sees it nowhere else, and it is where a sound answer to another question hides. A field that is only named otherwise is not told; on the practice set that was half of all answers, and noise.
- **"Best month" is no name for a figure.** The field's own is used.
- **A limit is held to the field's own unit.** "Over 150 euros" could pass as 15,000, in case the field counted cents, on a field that says it is in euros. The answer was "0 orders". What a figure may be multiplied by now follows from the unit.
- **`grain: "weekday"`** puts all Mondays together. "Which day of the week is busiest" had been answered with one day of the year.
- **A number of rows is not called a quantity**: "units sold" was the number of orders.

A third round of the same questions, over rows and over a database, found what no rule was wrong about and what could not be asked at all.

- **`{"met": [conditions]}`** is a figure: 1 for a row that meets them, 0 for one that does not, nothing for one that does not say. Its average is the percentage of rows that do. "What percentage of orders were refunded" had been answered with "3,862 different percentage of orders refundeds" and with "0 is 96.6% of the total". As a figure it goes by market, over time and into SQL with no code of its own there.
- **`"split"`** gives a trend a line for each value of a field, up to six. "Web and app over time" had been one line of both added together, or "from €175,401 in Web to €86,708 in App". Each line is the same trend asked again, so one query for each over a database.
- **A trend goes through time**, and is refused by any other field.
- **The same days of both.** A whole year against the eleven months there are of the next is sent back once, with the days to use.
- **A week that is cut short is said to be**, as a month was. Weeks go by their first day, and that day had been taken for all of the week.
- **How many orders** counts orders, and not the one market they were asked of.

What it costs: `@parergon/react/ask` adds 45 KB compressed to a page, and the docs had said 31, which was true when it was first written. The size check now holds it under 45.
