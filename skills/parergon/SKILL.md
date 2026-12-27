---
name: parergon
description: Draws the results of an AI app's tools as charts, tables, receipts, tickets and other cards in place of raw JSON, in React or Angular. Use when someone asks to add Parergon, to show tool results or structured output well in a chat or agent interface, or to replace JSON that a chat prints today.
license: Apache-2.0
compatibility: React 18.3 or 19, or Angular 22.2 or newer.
metadata:
  homepage: https://parergon.ostriumlabs.org
---

# Parergon

`ToolAnswer` takes what a tool returned and draws it. It chooses the layout from the data. No model is asked, nothing is sent anywhere, and you do not design a card. Your work is to find the right place in this app, and to say the few things the data does not say about itself.

```tsx
<ToolAnswer result={part.output} fallback={whatStoodHere} />
```

## 1. Look at the app first

- React or Angular, and which package manager. For another framework, stop and say that Parergon does not have it.
- Where a tool's result reaches the screen now. Search for `tool-`, `dynamic-tool`, `output-available`, `tool-call`, `toolName`, `JSON.stringify`.
- What each tool returns: read its code, its types and its tests. Collect one real result for each. If one holds money, find out from the database schema or the service's docs whether whole amounts are dollars or cents. For another currency the question is the same: whole units, or the smallest part of it.
- How the app does light and dark, and where its colours are.

## 2. Install

```sh
npm install @parergon/react@alpha      # React
npm install @parergon/angular@alpha    # Angular
```

If npm answers that there is no such package, it is not released yet. Then clone `https://github.com/Kesh3805/parergon` outside this app, run `pnpm install` and `pnpm packs react` (or `angular`) there with Node 24.15 or newer, and run the install line that it prints. If the app is built anywhere else, copy the printed files into the app first and install them from there.

## 3. Put it in

Import the stylesheet once, where the app imports its own. It is the only one you need.

**React**

```tsx
import { ToolAnswer } from "@parergon/react/tool-answer";
import "@parergon/react/tool-answer.css";
```

With the AI SDK, inside the code that already goes through `message.parts`:

```tsx
case "tool-getOrder":
  if (part.state !== "output-available" || part.preliminary) return existingToolState(part);
  return <ToolAnswer key={part.toolCallId} result={part.output} amounts="cents" fallback={existingToolState(part)} />;
```

In any other chat it is the same: at the place where a finished result is shown, pass it as `result`.

**Angular**: import `ParergonToolAnswer` from `@parergon/angular/tool-answer`, add `@parergon/angular/tool-answer.css` to `styles` in `angular.json`, and put what stood there before inside the element:

```html
<parergon-tool-answer [result]="part.output" amounts="cents"><app-old-result [part]="part" /></parergon-tool-answer>
```

Rules:

- **Name the tools.** Add it for tools whose results this reader may see. Do not add it for every tool at once, since some return internal data.
- **Leave out what the app hides today.** A result it keeps off the page stays off the page.
- **Only a finished result.** Keep the app's own loading, approval, refusal and error states as they are.
- **Leave the model's text alone.** `result` takes data, or JSON as text. For words and errors it shows `fallback`, so always give one. If a tool sends words, let `fallback` show them as a paragraph, not as JSON.
- **Do not reshape the data for it,** and do not write a component for a kind of result. If something looks wrong, see step 5.
- **Look at the app's CSS for rules with a class and a plain element,** such as `.bubble p` or `.message table`. Those reach into the answer. Narrow them to the app's own elements, as in `.bubble > p`. Rules for plain elements alone do no harm.
- The bubble round it needs room: a chart wants about 640 px and gives way to less. If bubbles shrink to fit their text, let this one be wider.

## 4. Make it this app's

- The app is always light, or always dark: wrap the chat in `<ParergonProvider theme="light">` from `@parergon/react`. In Angular, `provideParergon({ theme: "light" })` among the providers. The default follows the system.
- The app has a switch: pass its value as `theme`. In Angular, give a function that returns a signal: `provideParergon(() => computed(() => ({ theme: dark() ? "dark" : "light" })))`.
- Its colours: `brand={{ name: "app", radius: "12px", light: { accent: "#1d4ed8", series: ["#1d4ed8"] }, dark: { accent: "#8ab4ff", series: ["#8ab4ff"] } }}`. `accent` is for controls and `series` for charts, in order. Take the values from the app's own stylesheet. The font is the app's already.

## 5. Check it with real results

Run the results you collected through the function that decides what is drawn. It is the one the component uses.

```js
// check.mjs, in the app's folder. For Angular, import from "@parergon/angular/tool-answer/inspect".
import { inspectResult } from "@parergon/react/tool-answer";

const result = {}; // paste a real one
const { draws, problems, reasons } = inspectResult(result, { amounts: "cents" });
console.log(draws, problems, reasons);
```

- `draws` names the components, from the top. Empty means that `fallback` is shown.
- `problems` has to be empty, or each one explained to the person you work for:

| `reason` | What to do |
|---|---|
| `cents-or-whole` | Whole amounts beside a currency may be cents. Pass `amounts="whole"` or `amounts="cents"`, from what you found in step 1. **Never guess it. If the code does not say, ask.** |
| `no-amounts` | You gave `amounts`, and nothing was known to be money, so figures stand as they came. Name them: `fixes={{ "/rows/*/due": { unit: "GBP/100" } }}`, with `/100` for cents and without it for whole amounts. A currency with 1000 parts, such as KWD, cannot be written that way: leave that result to `fallback`, or have the tool send whole amounts |
| `not-a-date` | One date is written another way, so there is no line. Correct it in the tool |
| `mixed-currencies` | Amounts in different currencies cannot share a unit. Nothing to do if that is right |
| `nothing-there`, `not-a-number` | A path in `fixes` is wrong |
| any other | Part of the result is left out or left whole. Compare the screen with the data |

- A label or a unit is wrong: `fixes={{ "/months/*/rev": { label: "Revenue", unit: "USD" } }}`, with `*` for every row. `false` in place of the object leaves a field out.
- A finished card is wrong for this result: `cards={false}` gives the plain layout.

Once `problems` is settled, look **once** in a browser, with real results, at desktop width and at 390 px: an amount of money beside its source, that nothing is unstyled, and one result that shows `fallback`. Then run the app's own type check, tests and build.

That is enough. Do not check every field, tune how a component looks, look for places for more kinds of card, or write tests for what Parergon draws: it has its own.

Delete `check.mjs`.

## 6. Tell the person

Say which tools are drawn and as what, what you set for money and where you learned it, which `problems` are left, what you did not check, and by how much the build grew: a finished set of cards is not small. If the first screen has no tool results, load the component lazily. It is an alpha: names and props may change.

## When this is not enough

- Questions about rows, with answers the reader can change: https://parergon.ostriumlabs.org/docs/ask/index.md
- The app's own table and chart components in place of these: https://parergon.ostriumlabs.org/docs/your-design-system/index.md
- A model that plans the layout: https://parergon.ostriumlabs.org/docs/models-and-agents/index.md
- All of the docs: https://parergon.ostriumlabs.org/llms.txt
