## Tell a model what it can use

A model needs the list of components and the shape of your data. This writes the list from your catalog, so the two cannot drift apart:

::code component-list.ts

Add that to your prompt with the names and types of your data's fields, and ask for events in the [protocol](/protocol). Leave the values out of the prompt if you can: a model that never sees a figure cannot misquote it.

> This is a starting point. We have not measured how well any model plans with it. The engine refuses a bad plan whichever model wrote it.

## From the AI SDK

`fromUIMessage` turns a `UIMessage` from the [AI SDK](https://ai-sdk.dev) into a message. Tool results are ignored unless you name the tool. Those you name are put under `/tools`, by call id.

::example ai-sdk

It reads the message as it stands, so call it again as the message grows.

## From an A2UI agent

[A2UI](https://github.com/a2ui-project/a2ui) is an open format in which an agent describes an interface. In it, the agent sends the data as well. Here it can still send words, but figures come only from `hostData`:

::example a2ui

For a live agent, use `createA2UISession`: `push` each message, `end` when it finishes, and draw `snapshot()`.

The agent cannot write to `/host`, cannot have host data sent back to it in an event or a link, and cannot ask for a password.

This is part of A2UI 1.0, not all of it. Every one of its 43 official basic examples can be drawn. Input checks, choosing several options, icons, renderer functions and `sendDataModel` are not supported, and `diagnostics` lists whatever was left out of a given answer.
