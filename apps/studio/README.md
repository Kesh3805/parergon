# Studio

A tool for looking inside answers: stream them, step through their events, browse every component, and see where each figure came from. `gallery.html` shows one component in every state.

```sh
pnpm build
pnpm -C apps/studio dev   # http://localhost:5178
```

Asking your own question needs the [Worker](../worker) running too. Everything else works without a key. [Design notes](DESIGN.md)
