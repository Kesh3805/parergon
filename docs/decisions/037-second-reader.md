# 37. An answer is read again by a model that did not write it

Accepted, 17 December 2026

**Context.** An answer can be criticised and repaired before it is drawn. Half of that existed: `checkPlan` refuses, and the model gets one more try. What it cannot see is an answer that breaks no rule and misses the question.

**Decision.** `answerWith`, in `@parergon/react/prompt`, runs both around a model call the host gives it. The package still calls nothing by itself, names no provider, and nothing is added to the first load.

- **The checks stay the gate.** The reader can object and nothing else. A changed answer passes the same checks or is dropped. This does not go back on [ADR-035](035-checks-on-meaning.md): a model still vouches for nothing.
- **It can only cost time.** A reader that fails, is late or makes no sense leaves the answer as it was. There is one round, so two models cannot argue on.
- **A record.** `steps` holds every reply and what was found in it, for a host that wants to learn what its model gets wrong. Parergon stores none of it.

**Evidence.** The rule for shipping was committed before the 18 new questions were asked. 46 of 54 right before, 50 after, none spoiled. That is small, and [the trial](../../experiments/semantic/prompt-trial.md#a-second-reader) says what it does not show.

**Not built.** Separate critics for layout, accessibility and looks. Accessibility is tested in the components, where a plan cannot change it. For layout and looks there is no right answer to score a critic against until people have taken part in the trial of [ADR-036](036-layout-trials.md).

**When to drop it.** If a larger set of questions shows no gain, or a second try without an objection does as well.
