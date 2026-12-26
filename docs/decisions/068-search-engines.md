# 68. Search engines are offered the pages somebody wrote

Accepted, 26 December 2026

**Context.** Google's spam policy names many pages made without adding value, whatever made them. Our site map had 155 addresses, and 116 of them were the pages of single components, made from their definitions. Up to two thirds of the text of one stood on another.

**Decision.**

- **The page of a single component asks not to be listed** (`noindex, follow`) and is not in the site map. Its Markdown copy says the same in a header. `/docs/components/`, which shows them all, is listed.
- **Nothing changes for a reader or a coding agent.** The pages stay, with their links, the search in the docs, `llms.txt` and `components.json`. robots.txt lets everybody in, which a crawler needs to see the request.
- **No page is made for a search term.** Google says llms.txt, special markup and text written for models do nothing for it. We keep ours for coding agents.

**When to look again.** When Search Console shows the written pages listed. Then a component whose page has a guide of its own can be let in, one at a time.

**Not shown.** That these pages would have done harm. Component pages are ordinary in docs, and Google does not say where its line is. This is the careful choice for a site with no standing yet.
