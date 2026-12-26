# 52. An app may draw every answer itself

Accepted, 24 December 2026

**Context.** A team with a design system has its own metric, table and chart. A brand changes how ours look, not how they behave, so they would have two of everything. Replacing one of ours already worked by writing a whole catalog entry, but it was not documented, and its props were typed by hand. That is a reason for such a team to refuse.

**Decision.** Two ways, both keeping every rule. `replaceComponents` swaps the component of a type and leaves its definition alone. `createAnswer`, in an entry of its own, draws answers with an app's components only. Prop types are worked out from the schemas that check them, so the two cannot disagree.

**Only a table is required.** Automatic layout picks from twelve types. Four hold others and eight show data, and those eight can all be said as rows. So a type that is not connected is shown in the app's table with the same figures. Refusing it would make a team build eight components before the first answer; drawing ours would bring back what they came to avoid. A control or a button has no such stand-in and is refused.

**One engine.** What an answer is at a moment (`answer-state.ts`) no longer lives in the component that draws it, and both ways use it. A test draws the same data both ways and compares the types chosen. Without React, the headless entry with the engine is 24.3 KB compressed, against 44.9 KB for the styled one.

**Found on the way.** A message given data and no words drew nothing. It now draws the data.

**Not built.** Slots inside our components, such as a chart's tooltip alone, and source to copy into an app. Both wait for a team that asks. Angular does not have this yet.

**Not known.** No team outside this repository has tried it, and it has not been run with an existing component library.
