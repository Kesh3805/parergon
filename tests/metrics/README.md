# Speed and layout tests

Measures how fast answers are drawn while they stream, and how much the page shifts, in Chromium, Firefox and WebKit. Most have a limit that fails the test; the rest are reported.

```sh
pnpm --filter @parergon/react... run build
pnpm metrics
```

Close other heavy programs first: a busy computer makes the times worse.
