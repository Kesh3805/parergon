# Impeccable: vendored instructions only

- **Source:** https://github.com/pbakaus/impeccable (Apache-2.0; see `LICENSE` and `NOTICE.md`)
- **Version:** skill 4.13.8, engine pin 0.1.42, fetched from `main` on 14 Dec 2026 (main was at commit `f62fb69834780a3794a15656a1121ed51e915c05`)
- **Included:** `SKILL.md`, `reference/` (49 files), and the five `impeccable-*` agents in `.claude/agents/`, unmodified.
- **Deliberately left out:**
  - `scripts/` (the `impeccable` / `impeccable.cmd` launchers, `live-browser.js`, the screenshot library, the font index). The launcher downloads and runs a prebuilt native engine binary.
  - The upstream `.claude/settings.json`, which installs SessionStart, PostToolUse (Edit|Write) and Stop hooks that run that engine automatically.
- **Effect:** commands that call `scripts/impeccable` (context, detect, shot, live, generate, font-fetch, pin, hooks) are unavailable. SKILL.md's "Launcher unavailable" fallback applies: the skill reads PRODUCT.md and DESIGN.md directly and the playbooks (critique, audit, polish, animate, typeset, layout, and the others) still work.
- **To adopt the engine later:** review it and install it on purpose (upstream docs: https://impeccable.style/docs/); do not copy the hooks file in blind.
