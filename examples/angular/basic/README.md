# Parergon in Angular

One page with a planned answer, streaming, your own component, and the other entries of `@parergon/angular`. No key is needed.

```sh
npx degit Kesh3805/parergon/examples/angular/basic my-app
cd my-app
npm install
npm run dev
```

Open http://localhost:5190. The page is built with Vite. For an app from `ng new`, [the Angular page](https://parergon.ostriumlabs.org/docs/angular/) says what to install and where the styles go.

You can delete the `look` folder from your copy. It is a test that only runs inside the repository, where `pnpm angular:look` draws every component in React and in Angular and compares them.

To work on the example inside the repository, from its root:

```sh
pnpm install
pnpm --filter "@parergon/angular..." run build
pnpm --filter parergon-example-angular dev
```
