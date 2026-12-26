# 20. A2UI 1.0 comes in through an adapter that keeps the trust line

Accepted, 16 December 2026

**Context.** Reading existing protocols lets an app adopt Parergon without a new one. A2UI 1.0 fits our node map, but in A2UI the agent sends the data model and literals as well as the layout, so a plain adapter would end the one guarantee Parergon has: a figure comes from the host.

**Decision.** `createA2UISession` and `fromA2UI` (core, `/adapters`) turn A2UI messages into a message snapshot. **Message data holds host data only.** What the agent sent is resolved during conversion and can only become literal text, and the validator already refuses a literal in a figure. There is therefore no flag that says where a value came from, and none to forget. The agent reads host data under `/host`.

**Rules.** The agent cannot write under `/host`. Host data does not go back to it: not in an event, nor inside a web address or a Markdown link it wrote. A value shaped like one of our bindings is refused. A password field is refused, because a model that can draw one can phish with it. A refused component is replaced by a short notice, and the rest of the surface stays. Every property without effect is reported.

**Considered.** Three provenance classes as a property of each value, and an opt-in for agent figures. Keeping the two kinds of data apart gives the same guarantee with nothing new in the protocol. There is no opt-in until someone needs one. Data the host may receive is not always data the model may show anywhere. Hosts have `suppressed` annotations for that, and the event and link rules close the cases where it would leave the page; per-surface permissions are not built.

**What this does not promise.** An agent can still write a number in a sentence or a label, as it can in Markdown.

**Known limits.** Text computed from an input keeps the input's starting value. Input checks are reported, not run. `updateDataModel` does not overwrite what a person has already typed. Not built: AG-UI, the agent-facing capability messages, and A2UI 0.9.

**Evidence.** All 43 official examples are in the test suite unmodified, each with a list of what is not honoured. A property test sends random messages and checks that no figure comes from the agent; with the trust rules removed on purpose, it and ten other tests fail. The adapter is tree-shaken from apps that do not import it.

**Catalog.** A2UI inputs showed that Parergon had no text input, so `TextField` was added (31 components), with `justify` on `Row` and `size` on `Image`.
