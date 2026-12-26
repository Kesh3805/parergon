# Docs site

The pages at https://parergon.ostriumlabs.org/docs/. The guides are Markdown files in `src/pages`, and every example in them runs through the packages. The build writes plain HTML.

```sh
pnpm build
pnpm -C apps/docs dev   # http://localhost:5182
```

[Design notes](DESIGN.md)
