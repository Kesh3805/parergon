# 56. What goes out in the first alpha

Accepted, 24 December 2026

**Context.** Three developers who have never seen this repository will try a public alpha. Whatever is published can be relied on from that day, and most of what is here was built before anyone asked for it.

**Decision.** Three packages go out: core, markdown and react. They carry one version, and each asks for that exact version of the others, so core can change under React without breaking an app. Angular stays in the repository until an Angular team wants to try it: it has no `createAnswer`, and publishing it would promise two renderers at once. (Changed by [ADR-058](058-angular-in-the-alpha.md).)

**What is left out.** Entries that hold our own sample data. The manifests stay `private` here, so nothing is published by accident; `scripts/release.mjs` makes the files that are.

**What is promised.** `@parergon/react`, `/headless`, `/describe`, `/brand` and `/styles.css` are primary. The rest may change more between alphas. A snapshot lists every name in every entry, and a change to it goes in the changelog. Core's root still exports many names meant for renderers; they were left, since React needs them and no app is sent there.

**Checked.** The files are installed by name from a registry on this computer, under React 18 and 19 in Vite, and in Next.js 16 with the README's own code. Next.js found two faults that Vite could not: `createAnswer` needs a client file and nothing said so, and `readResult` returned a function, which passed the build and failed in production.

**Not checked.** Any version of Next.js but 16, the Pages Router, and installation from npm itself.
