# 31. The prompt is written from the catalog

Accepted, 17 December 2026

**Context.** Every host had to write its own prompt, and the sample in the docs listed props with nothing about what a component is for. None of the 38 built-in components said so anywhere a model could read it.

**Decision.** `@parergon/react/prompt` is an entry of its own, so the first load does not change; the lines about the built-in components live there for the same reason. A prop that must be bound is shown as `DATA`, never as a number, and one that names a field as `FIELD`. A model replies with a tree and not with ids and references, and the tree is turned into a surface. Nothing in a reply is mended: it is accepted whole or sent back.

**Values stay out.** The data is described by name and kind ([threat T10](../threat-model.md)). Even the number of rows is only said roughly, since an exact one is a figure a model could repeat. Field names are shown.

**Trial.** One small model and sixteen questions, in [the prompt trial](../../experiments/semantic/prompt-trial.md). It is not a benchmark.

**Limit.** A pipe cannot group rows. [ADR-032](032-derived-and-groups.md) answers that.
