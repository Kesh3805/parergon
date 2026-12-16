# Contributing

Issues and pull requests are welcome.

## Set up

You need Node 20 or newer and pnpm.

```sh
pnpm install
pnpm verify   # build, types, tests, React 18, size
```

Every component is in the gallery in each state it can meet: `/gallery.html` in the Studio, with `?type=Pareto&theme=dark&width=320&state=long&dir=rtl` to narrow it down. A new one needs a sample in `catalog-fixtures.ts` or `analysis-fixtures.ts`, and its own hard cases. `node scripts/pictures.mjs` compares every picture with the last commit. If you meant a change, name it in the commit message: `Pictures: Pareto`.

`pnpm e2e` runs the three sites in a real browser. Set `PW_CHANNEL=msedge` or `chrome` to use one you have.

Apps and tests read the packages from `dist`, so run `pnpm build` after changing a package.

## Where things are

- `packages/core`: the engine. No dependencies and no React.
- `packages/react`: the components and styles.
- `apps`: the docs, the showcase and the Studio.

## What a change needs

- **A test that fails without it.** For a fix, show the input that went wrong.
- **The rules kept.** A figure in a component comes from host data. Nothing a model wrote runs as code. No number appears on screen that is not a real value, animations included.
- **Room.** The first JavaScript load stays under 45 KB compressed. It is close to that now, so a new component usually loads on demand, as `@parergon/react/extras` does.
- **Keyboard, screen reader, reduced motion and right to left**, for anything on screen.

For a change in direction, read [docs/decisions.md](docs/decisions.md) first: it records why things are as they are, and what was tried and dropped.

Contributions are accepted under the [Apache License 2.0](LICENSE).
