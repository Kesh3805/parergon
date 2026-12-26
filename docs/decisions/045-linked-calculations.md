# 45. Linked calculations and shared selection

Accepted, 21 December 2026

**Context.** One selection shared across components, and sums across several controls, were possible only by hand: a `Select` could filter several components, but a click on a table row could not, and a figure built from two controls needed a `Derived` per step with nothing able to read its result.

**Decision.** Local state is the one graph. A `Calculation` writes its result to state under its `stateKey`; a selection is a state key too (`selectKey`, first value `defaultSelected`) on Table, Ranking, LineChart, BarChart and DonutChart. So filters, charts, tables, KPIs and other calculations follow both through `{ "state": … }`, the way they already followed a control, with no second store and nothing sent back to the server. The engine works every calculation out in dependency order inside the frame, before anything reads it, so one change moves them all together.

**No literal numbers.** Every term must be a binding or a state key; validation refuses a typed number (`binding.required`). The model can say how a figure is put together, never what it is, so it cannot write a rate or a price into the sum.

**Where a control starts (amended 22 Dec 2026).** That was not enough. The model types a control's range and first value, so two sliders fixed at 4,200,000 and a `max` of them read "Revenue $4,200,000", with working, and passed every check. Refusing typed ranges would refuse every honest "what if", so the figure says what it rests on instead: the frame carries `given` for each term (`suggested` until the reader sets the control, then `chosen`), it passes through chains and unseen nodes, and the line under the working reads "Rests on suggested values: Q1, Q2". A default bound to host data is not marked, and a second control with the same key cannot unmark a typed one.

**A closed list, not expressions.** `how` is add, subtract, multiply, divide, min or max, with 2 to 8 terms. An expression language would need a parser, precedence and a sandbox, and a reader could no longer see the working; a longer sum is a chain of named steps, each on show. A switch counts as 1 or 0, which is enough to include a cost or leave it out.

**Loops and keys.** Calculations that read each other in a loop are left blank with `calc.cycle`; the rest of the graph still works. A second calculation with the same key is degraded with `calc.duplicate-key`. Dividing by zero, a missing term or an overflow blanks that calculation and says which term stopped it. Results are rounded to 12 significant digits, so 0.1 + 0.2 reads 0.3.

**Units.** Terms that are added, taken away or compared must share a unit (a term without one takes the result's); multiply and divide may mix them, since days times yen a day is yen.

**Units that divide (22 Dec 2026).** `USD/100` draws cents as dollars, and the model writes the unit, so it could draw $1,482,000 as $14,820. It is now refused by the validator, not only by `checkPlan`, unless every field it is given to is named as cents or listed by the host in `policy.cents`; it cannot be applied twice. The question's notes no longer count as evidence: the renderer never sees them. A calculation of nothing but state may not use it.

**What loads later (amended 22 Dec 2026).** To make room, this change first moved every control and button into a part that loads as the provider mounts. CI measured what that did: an answer drawn before the part arrived moved 91px, server HTML held only the names, and the first update after arrival rebuilt each control, so a reader typing at that moment lost focus. Now the ordinary controls and the buttons are in the first load, and what moves is what only answers a hand: the slider's glide, rows that change places, the roll of digits. The components that still load later wait in their own shape, drawn with the same classes, and stay one component throughout. A test holds the part back and compares every one at 360 and 1200px. First load: 44.97 KB.

**Charts set it too (22 Dec 2026).** A bar picks its row by `x`, a slice its row by `label`, a line its `y` field. Legend names are toggles in the first load. Presses on the marks, and named buttons over bars for the keyboard, are in a part loaded on demand and laid over the plot, so nothing moves. Where a press would be a guess (a shared or missing name, two lines running together) the mark only follows. A bar chart's legend names series, which the key does not hold, so it is not pressable.

**Angular (closed 24 Dec 2026).** Charts there set the selection too, by the same rules ([ADR-051](051-angular-parity.md)).
