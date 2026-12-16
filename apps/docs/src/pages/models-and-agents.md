## Tell a model what it can use

A model needs the list of components and the shape of your data. This writes the list from your catalog:

::code component-list.ts

It describes props for schemas made with `s`. Describe a component that uses Zod or another library yourself.

Leave the values out of the prompt if you can: a model that never sees a figure cannot misquote it.

> This is a starting point. We have not measured how well any model plans with it. The engine refuses a bad plan whichever model wrote it.

## Ask for a plan, and wrap it yourself

Ask for one surface as JSON. Your server puts it in an event, beside the data it looked up:

::code server.ts

Send those lines from a route, and read them with [`follow`](/streaming#connect-your-server).

> Never forward an event a model wrote. `message.start`, `data.patch` and `dataOps` carry data, and Parergon trusts data.

## From the AI SDK

`fromUIMessage` turns a `UIMessage` from the [AI SDK](https://ai-sdk.dev) into a message. A tool's result is left out unless you name the tool. Those you name are put under `/tools`, by call id. The name of every tool is shown while it runs, and so is the text of its error, so clean error messages before they reach the browser.

::example ai-sdk

It reads the message as it stands, so call it again as the message grows.

## From an A2UI agent

[A2UI](https://github.com/a2ui-project/a2ui) is an open format in which an agent describes an interface. In it, the agent sends the data as well. Here it can still send words, but figures come only from `hostData`:

::example a2ui

For a live agent, use `createA2UISession`: `push` each message, `end` when it finishes, and draw `snapshot()`.

The agent cannot write to `/host`, cannot have host data sent back to it in an event or a link, and cannot draw a masked password field. It can still label a plain text field "Password".

This is part of A2UI 1.0, not all of it. Every one of its 43 official basic examples can be drawn. Input checks, choosing several options, icons, renderer functions and `sendDataModel` are not supported, and `diagnostics` lists whatever was left out of a given answer.
