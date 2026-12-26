# 1. Workspace and TypeScript conventions

Accepted

pnpm workspaces; ESM only; `"type": "module"`; TypeScript strict with `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess` and `verbatimModuleSyntax`; `module: nodenext` (relative imports carry `.js`); target ES2022 so consumers need no downlevelling for modern browsers and Node ≥18.
