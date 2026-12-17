/** Takes the picture that links to the site show: `node scripts/og.mjs` with `vite preview` running. PW_CHANNEL picks an installed browser. */
import { chromium } from "@playwright/test";

const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
await page.goto("http://localhost:5187/");
// A picture has no pointer and no links, so it keeps the claim and the answer.
await page.addStyleTag({ content: ".hero nav a:not(.name), .theme, .go, .hand { display: none !important } .work .prg-plot > svg { min-height: 0 !important } .hero { min-height: 630px !important; padding-block: 40px 56px !important } h1 { font-size: 64px !important } .pitch p { font-size: 20px !important }" });
await page.waitForTimeout(800);
await page.screenshot({ path: "public/og.png" });
await browser.close();
