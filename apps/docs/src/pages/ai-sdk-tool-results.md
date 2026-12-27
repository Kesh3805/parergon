In the AI SDK, a finished tool call is a part of the message with `state: "output-available"` and the result in `output`. The usual way is to write a component for each tool and pick it by the part's `type`, such as `tool-getRevenue`. That is a good way when you have a few tools and know how each should look.

Parergon is for the other case: tools whose results you would rather not design one by one.

## In a chat you already have

If your app draws the message's parts itself, leave it that way. Where a finished result goes, put `ToolAnswer`:

::code recipes/your-chat/Parts.tsx

Your words, their order and their streaming do not change. It works the same in [assistant-ui](https://github.com/Kesh3805/parergon/tree/main/examples/react/assistant-ui) and in any other chat, and in Angular as `<parergon-tool-answer>`.

- **What it draws.** An order with a total becomes a receipt, a delivery a tracker, a support request a case. For anything else it lays out charts, tables and figures from the data. Under a finished card, "All fields" opens the rest of the record. `cards={false}` turns finished cards off.
- **What it reads.** JSON, JSON as text, and results of the Model Context Protocol. For words and empty results it shows `fallback`, and for an error of the protocol. An error that a tool sent as data stands over the rest as an error.
- **In a bubble.** Inside a chat bubble it draws no cards of its own, and stands on the bubble. It looks for one by itself, and `flat` or `flat={false}` decides it. Your rules for the bubble's Markdown, such as `.bubble td`, do not reach in.
- **Where there is no room.** Rows that do not fit are laid out one by one, each field under its name, so nothing is past the edge.
- **Money.** 2500 beside "USD" is $2,500 in one service and $25.00 in the next. Say which with `amounts="whole"` or `amounts="cents"`. Until you do, such an amount has no currency sign and makes no receipt.
- **What to look at.** `inspectResult(result)`, from the same import, returns what would be drawn and every problem found, for a script or a test.

With every business card in it, it adds about 77 KB of compressed JavaScript to a page that has Parergon already. Load it with `lazy()` if the first screen has no tool results.

A coding agent can do all of this from [our skill](/agents).

The rest of this page is for a chat in which Parergon draws the whole message, text included.

## The server

Nothing here is ours. It is a route on the AI SDK with one tool.

::code recipes/ai-sdk/route.ts

## The page

`tools` names the tools whose results may be shown. `"auto"` works the layout out from what came back.

::code recipes/ai-sdk/Chat.tsx

Asked how the second quarter was, the tool above gives a total and a line chart, with the model's text under them. This is the same thing with one figure, described by hand:

::live ai-sdk

## What happens while it streams

- **While a tool runs**, the reader sees what it is doing, worked out from its name: `get_sales` is "Looking up sales…".
- **When it is done**, its result is laid out. Text that comes after it streams below.
- **When it fails**, the reader sees "Could not look up sales" and the text of the error, so keep addresses and keys out of it.
- **If a tool is called twice**, both results are shown, and the second is numbered.

## Which results are shown

Only those of tools you name. The result of any other tool is left out of the message's data, so nothing can draw it. Name a tool only if you would show its result to this reader.

A result has to be plain JSON. If a label or a unit comes out wrong, print `describeData(output)` once, correct it, and give that list in place of `"auto"`.

## Questions

### Which version of the AI SDK does this work with?

A test runs both files above against `ai` 7.1.10 and `@ai-sdk/react` 4.0.206, with a stand-in for the model. `fromUIMessage` reads the message's shape and does not import the AI SDK.

### Can a model choose the layout too?

Yes. Your server asks for a plan and sends it as a data part. [The example app](https://github.com/Kesh3805/parergon/tree/main/examples/react/ai-sdk) does that with a real model.

### Does it work with approval of tool calls?

A call that waits for approval is shown as a tool that is still running. The buttons to approve it are yours to draw.
