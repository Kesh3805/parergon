Parergon is early. Here is what works, what does not, and what nobody has tried.

## Works today

- React 18 and 19, with server rendering. Tests take over the server's HTML in a browser page for automatic layout, every business and agent card, a stream that goes on, and [your own components](/your-design-system), and check that dates do not depend on the time zone. Every change also builds a new Next.js 16 app from the packed files, with the code from the package's README, and opens it in Chrome.
- {{count}} components in the default catalog, {{extras}} extras, {{cards}} business cards in {{packs}} packs, {{agents}} cards for agents and one card a model designs, four brands, and light and dark.
- Streaming with lost, repeated and out of order events.
- Automatic mode, planned answers, actions, and your own components.
- Messages from the AI SDK, and parts of A2UI 1.0 and AG-UI 1.0.
- A check that reads what a plan means before it is shown: currencies mixed, rows left out, rates added up, a word the data does not use.
- A second reading of an answer that passed, by a model that did not write it. It can ask for a change and cannot approve anything.
- The packages as they will be published, installed by name with npm in a new folder, under React 18 and 19. [One example app](https://github.com/Kesh3805/parergon/tree/main/examples/ai-sdk) runs on the AI SDK with a real model.
- The first JavaScript load is under 45 KB, compressed, without React. Styles add about 14 KB. Markdown loads with the first text, and maths when an answer has some. Every change is checked against that limit.

## What we stand behind

Not every part is promised to the same degree.

| Part | What to expect |
|---|---|
| **Core.** The {{count}} built-in components, automatic layout, streaming, checks and actions, [your own components](/custom-components) and [your design system](/your-design-system) | Fixed first. A change that breaks you is in the changelog, with what to do |
| **Optional.** The {{extras}} [extras](/api), [grid and workspace](/workspace), [larger charts](/charts), [runs](/runs) and [gated actions](/gated-actions) | Mistakes are fixed. Names and props may still change |
| **Examples.** The {{cards}} [business cards](/business-cards) and {{agents}} [agent cards](/agent-cards) | They are tested and work. They may move or be dropped, and no new ones are planned until apps ask for them |

Each optional part and example is an import of its own, so what you do not import costs you nothing.

## Not there yet

- **It is not on npm.** The package names may change before it is.
- **Breaking changes will happen.** The version in the code is `0.1.0-alpha.0`: an alpha, and not released.
- **Angular has less than React.** It draws the built-in catalog, but not the cards of `extras` and `packs`, the agent cards or the experience layer. [What it has today](/angular). There is no renderer for any other framework.
- **US English number formats**, and English words such as "No value".
- **Models still get some questions wrong.** The check stops the mistakes it knows. [How each model did on 24 fixed questions](https://github.com/Kesh3805/parergon/blob/main/docs/prompt-trial.md).
- **A title can still claim what the rows do not bear out.** A second reader looks for that and misses some: it let "Profit" through for revenue less refunds. Nothing checks words against figures for certain.

## Not tested yet

- Which layout of an answer people read best. [The Studio asks you eight questions](https://parergon.ostriumlabs.org/studio/#t=take-part), as a chart or as a table. That is a pilot: it finds out whether the questions work. The study after it needs about 700 people, and [how it will be read](https://github.com/Kesh3805/parergon/blob/main/docs/trials-protocol.md) is written down already. Parergon does not learn from what readers do.
- With a screen reader, by a person.
- By anyone outside the project, in a real product.
- Against people's own judgement of which answers look best as a chart, a table or plain text.

Tests run in Chromium, with a smaller set in Firefox and Safari's engine. The [traceability table](https://github.com/Kesh3805/parergon/blob/main/docs/genesis/TRACEABILITY.md) lists each requirement with its test.
