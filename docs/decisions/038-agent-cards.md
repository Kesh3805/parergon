# 38. Cards for an agent at work, outside the default catalog

Accepted, 17 December 2026

**Context.** A proposal asked for an interface vocabulary for assistants that are always on: eight catalogues of ten components, and fifteen to begin with. Parergon had charts and business cards, and nothing for a plan, a source or a request to act.

**Decision.** The fifteen are in `@parergon/react/agents`, in six packs. They are built like the business cards ([ADR-028](028-business-cards.md)): one path to a record, fields found by name, and nothing filled in. The built-in catalog and the first load are unchanged. A pack alone adds 4.3 to 8.4 KB, all six 17.3 KB, and the styles 3.4 KB.

**Names.** Ours carry no "Card", as elsewhere: `Source` (SourceCard), `Citations` (CitationCluster), `Evidence` (EvidenceMatrix), `Brief` (ResearchBrief), `TaskPlan`, `RunLog` (ExecutionTimeline), `ToolCall` (ToolCallCard), `BackgroundRun` (BackgroundRunCard), `Approval` (ApprovalRequest), `Changes` (ActionDiff), `Automation` (AutomationCard), `EventFeed`, `Memory` (MemoryCard), `Artifact` (FileArtifact), `Insight` (ProactiveInsight).

**The card collects an answer and allows nothing.** The proposal set that limit, and the engine already works so: a handler belongs to the app. Three things had to be added, because a model writes the plan the card sits in:

- A button's payload must be exactly the id on show and the button's own word, and all buttons must name one action. Otherwise a person could read one request and answer another, or decline and have it approved.
- A card that asks takes no `fields`, `unit` or `title` from the plan. `fields` could have pointed "risks" at nothing, and the risk would have been gone without a word.
- A request cannot be answered while something that matters is withheld or unreadable, or after it changed until it has been read again.

**A review found more, and the first version was wrong.** An independent reader wrote 93 tests that should have held and did not. The worst: the path of a file to delete was never shown; a second name for who gets a file was dropped; a change seen through a moment of loading was missed; a question about $20 could be confirmed after the amount became $2,000; and `Changes` took a button that could send an approval under any label. The tests are kept in `agents-review.test.tsx`. From them: an approval shows all of its record, one answer belongs to one version of it, declining is always offered, and the other agent cards take no button.

**What stays open.** Only the app can know which of its records is the request, and a general `Button` can still name the app's action. The docs say to give that action a `confirm` in the app's own words.

**Wrong is worse than empty, again.** Evidence counts sources and does not say what is true. A run shows no time left and no "2 minutes ago". A failure folded away is named on the fold.

**The live answers are not told of them.** No agent is at work in the Studio's sample data, and a longer prompt costs accuracy and quota.

**Not built.** The catalogues for teams and for an inbox, and most of the other 65 components. A graph of agents that start others needs its own study: none of our forms draws one well on a phone.

**Not measured.** Whether a model picks these well: no real model has been asked. Whether people decide better with the approval card: no person has tried it.
