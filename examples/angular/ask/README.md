# Questions about data, in Angular

The chat of [the React example](../../react/ask) with `Chat` from `@ai-sdk/angular` and `<parergon-ask-answer>`. Start that one first: it is the server.

```sh
pnpm --filter "@parergon/angular..." run build
pnpm --filter parergon-example-ask dev
pnpm --filter parergon-example-ask-angular dev
```

Open http://localhost:5192.

The three commands run inside a copy of the repository. The server is [the React example](../../react/ask), which needs a Gemini key: its README says where to put it.

## In your own app

This example is built with Vite. In an app from `ng new`:

1. Install Parergon as the [Angular page](https://parergon.ostriumlabs.org/docs/angular/) says, then `npm install ai@7.1.20 @ai-sdk/angular@3.0.210`.
2. Copy `src/main.ts` over your `src/main.ts`, and remove its three `.css` imports. The Angular CLI does not take them there.
3. Name the styles in `angular.json` instead: `"styles": ["src/styles.css", "@parergon/angular/styles.css", "@parergon/angular/ask.css"]`.
4. Add `:root { color-scheme: light dark; }` to `src/styles.css`, so the page is dark when the answers are.
5. Run a server that answers `POST /api/chat`. It is not Angular's: [the guide](https://parergon.ostriumlabs.org/docs/ask/) has the route.
6. Send `/api` to it while you develop. Put this in `proxy.conf.json`, with your server's port:

```json
{ "/api": { "target": "http://localhost:5191", "secure": false } }
```

Then run `ng serve --proxy-config proxy.conf.json`.

The first build warns that `@vercel/oidc`, which comes with `ai`, is not an ES module. The build still works.
