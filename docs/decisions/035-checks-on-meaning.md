# 35. A figure must cover what it says, and fixed questions test it

Accepted, 17 December 2026

**Context.** A plan can be valid and still mislead: zero for a word the data never uses, a total that skips the rows with nothing in them, one currency called the whole.

**Decision.** `checkPlan` asks what each figure leaves out. Leaving out is allowed when the label says so. Refused: a filter for a word that neither a row nor the app vouches for, dates beyond what the rows hold, a number compared with a word, currencies added up with or without a unit, "/100" on an amount nothing says is in cents, sums over missing values, and rates or averages that are summed or averaged.

**The suite.** `experiments/semantic` holds 24 questions. Each has right plans, wrong ones, and what the finished page must and must not say. Rendering and meaning are scored apart, because every wrong answer here renders. The questions are ours, so they show what we thought to ask.

**What it found.** An average of monthly averages, when the suite was written. Then the first real model: six of 24 answers were incomplete or wrong and passed, such as US and Canadian dollars added together with no unit, and conversion rates of three channels added up to 34%. A later run found the opposite fault: a correct division refused because its unit, "ratio", was read as that of the two figures in it. Each is now a case or a test.

**Still open.** A title can claim what the rows do not bear out. Reading claims needs a model, and a model cannot vouch for a model. It is in the suite as a known fault.

**AG-UI.** The adapter takes a declared part of AG-UI 1.0: text, tools, runs, snapshots and, if the host asks, state. Surfaces in CUSTOM events are not read, because a model may have written them.

**Packages.** Both are at `0.1.0-alpha.0` and still private. `scripts/consumer.mjs` packs them and installs them with npm outside the repository, under React 18 and 19, in CI.
