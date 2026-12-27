# Frequently asked questions

## How is this repository organised?

Parergon is a pnpm workspace. Applications live in `apps`, shared code lives in `packages`, and there are `examples`, `experiments`, `scripts` and `tests` folders for supporting material.

## What do I need before installing?

Use the Node.js version in `.nvmrc` and install dependencies with pnpm so `pnpm-workspace.yaml` and `pnpm-lock.yaml` are respected. Installing with another package manager can create a second lockfile and hide workspace problems.

## How do I run one app or package?

Check the scripts in the root `package.json` first, then the `package.json` inside the app or package you want. Prefer the workspace filter syntax from pnpm when a script should run in only one workspace.

## What if TypeScript cannot find a workspace package?

Confirm the package name in its `package.json`, check that the importing package lists it as a workspace dependency, reinstall with pnpm, and restart your editor TypeScript server. Also check `tsconfig.base.json` for shared path settings.

## What if a build works locally but fails in CI?

Compare the Node.js and pnpm versions, delete local build output, install from the lockfile without updating it, and run the same root script that CI runs. Note the first failing package rather than only the final error.

## Where should examples and experiments go?

Put small usage examples in `examples`. Keep exploratory work in `experiments` until it is ready to become supported package or app code.

## What should a bug report include?

Include your operating system, Node.js version, pnpm version, the app or package involved, steps to reproduce, expected behaviour, actual behaviour and the first relevant error with secrets removed.
