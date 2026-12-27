# Contributing

Issues and pull requests are welcome. You do not have to write code: the most useful thing you can send is a tool result from a real app, with made-up values, that Parergon draws badly. [Open an issue](https://github.com/Kesh3805/parergon/issues/new/choose) with the JSON and what you wanted to see.

For a fix, open the pull request straight away. For a new component, a new export or a change in how something behaves, open an issue first. Some things are closed for now, and it would be a pity to see your work turned down: new card types, renderers for other frameworks, and new themes ([why](docs/decisions/053-support-and-freeze.md)).

Everybody who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Set up

You need Node 24 (24.15 or newer) and pnpm 10. `corepack enable` gives you the right pnpm.

```sh
pnpm install
pnpm build    # apps and tests read the packages from dist, so run it again after changing a package
pnpm test
```

Then start what you want to look at:

```sh
pnpm -C apps/studio dev     # every component, on http://localhost:5178
pnpm -C apps/docs dev       # the docs, on http://localhost:5182
pnpm -C apps/showcase dev   # the showcase, on http://localhost:5180
```

None of these needs an API key. `pnpm site` builds the whole site into `_site`, and `pnpm -C apps/worker dev` serves it with its API on http://localhost:8787. Only that API needs a key, `GEMINI_API_KEY` in `.env`.

## Where things are

| | |
|---|---|
| `packages/core` | The engine. No dependencies, and no React or Angular |
| `packages/react` | The components and styles |
| `packages/angular` | The same in Angular 22.2 or newer |
| `packages/cards` | The cards from React's source, bundled for Angular |
| `packages/markdown` | The Markdown parser and sanitizer both use |
| `apps/docs/src/pages` | The guides, in Markdown |
| `examples` | Small apps that use it |
| `tests` | Speed and layout in real browsers, and React 18 |
| `experiments` | What we tried on models and layouts. Nothing here is published |

A fix in one component:

1. Find it in the Studio's gallery, `http://localhost:5178/gallery.html?type=Pareto`. `&theme=dark&width=320&state=long&dir=rtl` narrows it down.
2. Write the test that fails, beside the others in the package's `test` folder.
3. Change the component. If it is a built-in one, Angular draws it with code of its own in `packages/angular`, and both should say the same.
4. Run the test of that package alone: `pnpm --filter @parergon/react test`.

A new component needs a sample in `apps/studio/src/catalog-fixtures.ts` or `analysis-fixtures.ts`, and its own hard cases.

## What a change needs

- **A test that fails without it.** For a fix, show the input that went wrong.
- **The rules kept.** A figure in a component comes from host data. Nothing a model wrote runs as code. No number appears on screen that is not a real value, animations included.
- **Room.** `pnpm size` checks what an app has to load. It is close to the limit, so a new component usually loads on demand, as `@parergon/react/extras` does.
- **Keyboard, screen reader, reduced motion and right to left**, for anything on screen.
- **Plain words** in the docs, and nothing claimed that a test or a source does not show.

For a change in direction, read [the decisions](docs/decisions/README.md) first: it records why things are as they are, and what was tried and dropped.

## Before you open the pull request

```sh
pnpm verify   # build, types, tests, React 18, Angular, size
```

`pnpm consumer`, `pnpm consumer:next` and `pnpm consumer:angular` install the packages in new apps, as people will get them.

If you changed how something looks:

- `pnpm e2e` runs the sites in a real browser. Set `PW_CHANNEL=msedge` or `chrome` to use one you have.
- `node scripts/pictures.mjs` compares every picture with the last commit, and `pnpm angular:look` compares React with Angular. It draws without the graphics card, so `node scripts/pictures.mjs HEAD` reports nothing in a clean checkout. Name what you meant to change in the commit message, as `Pictures: Pareto`. The check on your pull request reads it there.

CI runs all of this too, so a pull request that is not finished is fine: open it as a draft and ask. The first time you contribute, a maintainer has to start CI for you. This is a young project with one maintainer, so an answer can take some days.

You may use an AI assistant. You are the author of what you send: read it, run it, and be able to say why it is right.

How a version reaches npm is in [Releasing](docs/releasing.md).

Contributions are accepted under the [Apache License 2.0](LICENSE).
