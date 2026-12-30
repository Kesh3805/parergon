| | A2UI | Parergon |
|---|---|---|
| What it is | [A format](https://a2ui.org/specification/v1.0-a2ui/), with renderers and tools for it | An SDK for React and Angular, with a format of its own |
| What the agent sends | The layout and the data | The layout. The data comes from your app |
| Where figures come from | [Typed, or from a data model](https://a2ui.org/concepts/data-binding/) that your server or the agent fills | Always a pointer into your data, in charts, tables and KPIs. A typed one is refused |
| Ready-made components | [18, with form inputs](https://a2ui.org/concepts/catalogs/). No chart and no table: you add your own | [{{count}} by default](/components), with charts, tables and forms |
| When something is wrong | [It is checked, and the errors can go back to the agent](https://a2ui.org/concepts/inference-formats/) | The plan is refused, and the text stays. Your server can ask again with the reasons |
| Where it runs | [React, Lit, Angular, Flutter, SwiftUI, Jetpack Compose](https://a2ui.org/concepts/sdks/) | React and [Angular](/angular) |
| On npm | Yes | As an alpha |
| Licence | [Apache-2.0](https://github.com/a2ui-project/a2ui) | Apache-2.0 |

## Choose A2UI when

- One agent has to drive a web page and native phone apps.
- The agent and the app belong to different teams or companies, and need a format they both agreed on.
- You have your own design system on each platform, and want it drawn with that.

## Choose Parergon when

- Your app is in React or Angular, and the data is yours and not the agent's.
- You need charts and tables that work now, with no catalog to write first.
- You want tool results laid out with no model.

## Use them together

Parergon can draw the answers of an A2UI agent. `fromA2UI` turns the agent's messages into a Parergon answer, and figures come only from the data you pass as `hostData`. It reads part of A2UI 1.0, not all of it. [What is read, with an example that works](/models-and-agents#from-an-a2ui-agent).

If you want everything in the format, use [the official React renderer](https://a2ui.org/reference/renderers/), `@a2ui/react`.

## How this was checked

We read A2UI's docs on 23 December 2026, when 1.0 was the current version, and followed the links above. We did not build the same app in both, so this says nothing on speed or on how good the answers are. If something here is wrong or out of date, [tell us](https://github.com/Kesh3805/parergon/issues) and we will correct it.
