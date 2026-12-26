# Worker

The Cloudflare Worker that serves the site, plans the Studio's answers with Gemini, and offers the docs to agents at `/mcp`. It has limits on how often it can be asked.

```sh
pnpm site                 # builds the site it serves, into _site
pnpm -C apps/worker dev   # http://localhost:8787
```

Put `GEMINI_API_KEY=...` in `.env` at the root of the repository. Git ignores that file. CI deploys the Worker from `main`.
