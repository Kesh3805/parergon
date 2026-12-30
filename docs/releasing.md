# Releasing

A version reaches npm in two steps, and the second one is always a person's:

1. The [Release workflow](../.github/workflows/release.yml) builds the packages from `main`, installs them as a stranger would, audits them, and hands the files to npm's [staging area](https://docs.npmjs.com/staged-publishing/).
2. A maintainer looks at the files on npmjs.com and approves them, with a second factor.

No npm token is kept anywhere. npm trusts this one workflow, and only to stage. The job it trusts runs none of our code and none of our dependencies.

## Each release

1. Set the same version in the five `package.json` files under `packages/`, and write it in [the changelog](../CHANGELOG.md). Push to `main` and wait for CI to pass.
2. Start it: `gh workflow run release.yml -f version=0.1.0-alpha.0`. It stops if CI has not passed for that commit, or if a package is at another version.
3. On npmjs.com, open **Staged Packages**. There should be five, at that version, tagged `alpha`. Wait until `npm stage list` says `staged` for all five: npm reviews each file first, and refuses to approve one that still says `validating`. Then approve them together, `core` first, and stop if one is refused.
4. Try it from an empty folder: `npm install @parergon/react@alpha react react-dom`, then `npm audit signatures`.
5. Say so in [released.json](released.json), and push. The docs give that version as the one on npm, and drop the notes about what it did not have yet.

`core` is staged first and `angular` last, because each needs the ones before it. Approve all five at once, or an install in between finds something missing.

**`npm install @parergon/react`, without `@alpha`,** takes the version tagged `latest`. Until there is a stable version, point it at the alpha, for each of the five: `npm dist-tag add @parergon/react@0.1.0-alpha.0 latest`.

A version cannot be used twice, and after 72 hours it can seldom be taken back. To warn people off a bad one, use `npm deprecate` and release the next.

The link to the example in StackBlitz, in the README, the docs and the example, names one commit. StackBlitz can hang the first time it is asked for a folder it has not seen, so after changing the link, open the new one twice before you push.

Between releases, the docs describe what is on `main`. Where a reader would miss it on npm, write `{{before 0.1.0-alpha.2}} It is not in {{released}} yet.{{/before}}`, with the version it will come in.

## Once, before the first release

Done on 29 December 2026, for these five. A new package needs it again.

npm can only be told to trust a workflow for a name that exists. Staging something under a new name makes it exist, with a public placeholder, `0.0.0-stage`. **From here on the names are taken in public.**

1. In the repository's settings, make an environment called `npm`. Allow only the branch `main`, and require a review.
2. `node scripts/names.mjs ../parergon-names`
3. `npm login`, as an owner of the `parergon` organisation. Then, in each of the five folders it made: `npm stage publish --tag alpha --access public`.
4. For each of the five: `npm trust github @parergon/core --file release.yml --repo Kesh3805/parergon --env npm --allow-stage-publish`
5. On npmjs.com, reject the five `0.0.0-name.0` packages under **Staged Packages**. They were only there to make the names.
6. Release, as above, within two days: npm drops a trusted workflow that has not been used by then.
7. For each package, under **Settings**, **Publishing access**, choose the option that requires two-factor authentication and disallows tokens.

## Rehearse it

Nothing here leaves the computer:

```sh
pnpm build
node scripts/release.mjs ../parergon-release   # the five files, as npm would get them
pnpm consumer                                  # installed by name from a registry on this computer
pnpm consumer:next
pnpm consumer:angular
pnpm consumer:audit                            # what npm knows against them and all they bring along
```
