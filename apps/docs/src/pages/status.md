Parergon is early. Here is what works, what does not, and what nobody has tried.

## Works today

- React 18 and 19, with server rendering.
- {{count}} components in the default catalog, {{extras}} extras, {{cards}} business cards in {{packs}} packs and one card a model designs, four brands, and light and dark.
- Streaming with lost, repeated and out of order events.
- Automatic mode, planned answers, actions, and your own components.
- Messages from the AI SDK, and part of A2UI 1.0.
- The first JavaScript load is under 45 KB, compressed, without React. Styles add about 14 KB. Markdown loads with the first text, and maths when an answer has some. Every change is checked against that limit.

## Not there yet

- **It is not on npm.** The package names may change before it is.
- **Breaking changes will happen.** There is no version to pin.
- **React only.** The engine has no framework in it, but nobody has written another renderer.
- **US English number formats**, and English words such as "No value".
- **No AG-UI adapter.**
- **The prompt has had one small trial**, with one small model and 16 questions. How others do with it is not known.

## Not tested yet

- With a screen reader, by a person.
- By anyone outside the project, in a real product.
- Against people's own judgement of which answers look best as a chart, a table or plain text.

Tests run in Chromium, with a smaller set in Firefox and Safari's engine. The [traceability table](https://github.com/Kesh3805/parergon/blob/main/docs/genesis/TRACEABILITY.md) lists each requirement with its test.
