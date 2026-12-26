# 58. Angular has what React has, and goes out with it

Accepted, 25 December 2026

**Context.** The first people who will try the alpha work in Angular. [ADR-056](056-first-alpha.md) kept Angular back until such a team existed, and [ADR-053](053-support-and-freeze.md) froze more of it until someone asked. Angular is wanted for the first alpha.

**Decision.** Angular gets the extra, business and agent cards, the model prompt, the event feed, the experience layer and answers drawn by an app's own components. `@parergon/angular` and a new `@parergon/cards` join the first alpha, which is five packages at one version.

**The cards are not written twice.** There are about sixty, some 6,000 lines. `@parergon/cards` bundles the React package's own source with Preact in place of React, and an Angular component draws them. A second copy by hand would have drifted, and each fix would have been made twice. It costs an app that uses them 12 KB for the renderer and its share, and Angular cannot reach inside one: an app that wants a card another way makes its own. The built-in catalog stays native Angular.

**Shared with React.** The prompt, the motion rules and coordinator, and the rules for saying a chart as a table moved to core. React keeps its exports.

**Angular 22.2 or newer.** `@boundary`, which keeps one failed component from taking the answer with it, first exists there. An Angular library also works only in apps of the version it was built with or newer. Angular 21 was considered and dropped: the teams asking are on 22.

**Checked.** Every card in both packages from the Studio's samples, awkward ones included, with its controls used. New apps on 22.2.0 and 22.3.4, from the files that would be published: strict templates, server rendering, and a browser that takes the page over.

Every component and card is also drawn by both packages in a browser, alone, in a grid and in a card, at two widths and in light and dark: 1,386 drawings, each element compared by place, size and look.

**What that found.** Two quick presses could both approve and decline. The server sent Markdown with its asterisks showing. Charts and totals in a grid or a card were spaced differently, because Angular put an element round them that the styles did not expect. All are fixed and tested.

**Not built.** `KeepPlace`: it needs to see the page just before a change, and Angular offers no such moment.
