# 49. What Parergon is, and what it is not

Accepted, 23 December 2026

**Context.** An earlier front page led with a savings calculator and never said that Parergon is an SDK. It was taken for a finance tool.

**Decision.** Parergon turns AI responses into interfaces. It is an SDK for developers whose AI app gets structured results and has to show them. The front page says so first, then shows four kinds of answer, the layout being picked from data, a follow-up, a refused figure, the cards, and the code. The savings demo is removed.

**The order of what matters.** It looks good without work. It picks a fitting layout from the data and can say why. Figures come from the app. It fits into a chat that already exists.

**Paused until an app outside this repository uses it.** New components and card packs, more of the Angular renderer, new protocols, themes, anything hosted. Fixes to what exists go on.

**Lifted for Angular (24 Dec 2026).** The first people to try it work in Angular, so its renderer was completed without waiting for an outside app. The rest of the pause stands ([ADR-051](051-angular-parity.md)).

**A new feature must answer three questions.** Who needs it, what they do today instead, and why they would switch.

**Not known yet.** Whether developers want this. No app outside this repository uses it, and it is not on npm. Two trials on coding agents have compared it with ordinary React since, and neither found that it saves work: [a first page](../../experiments/research/plain-react-contest.md) and [a live answer](../../experiments/research/live-answer-trial.md). No person has tried it yet.
