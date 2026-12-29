| | CopilotKit | Parergon |
|---|---|---|
| What it covers | The chat, the [runtime](https://docs.copilotkit.ai/concepts/oss-vs-enterprise), and the link to your agent | Drawing the answer. Nothing else |
| What the model writes | Arguments for [your components](https://docs.copilotkit.ai/generative-ui/tool-based), or an A2UI layout. There are [seven ways](https://docs.copilotkit.ai/concepts/generative-ui-overview) in all | JSON that names components |
| Where figures come from | Written by the agent, or bound to data. You can [`bind` a prop](https://docs.copilotkit.ai/generative-ui/components/state-and-actions) of your own component, so that the agent never sets it | Always a pointer into your data, in charts, tables and KPIs. A typed one is refused |
| A tool result with no model | [Your component for each tool](https://docs.copilotkit.ai/generative-ui/tool-rendering), a plain card for the rest, or a [layout you wrote](https://docs.copilotkit.ai/generative-ui/a2ui/fixed-schema) | [Automatic mode](/automatic) lays it out from its shape |
| Ready-made components | [69, with charts, tables, forms and a map](https://docs.copilotkit.ai/generative-ui/components/standard-catalog). Experimental | [{{count}} by default, {{extras}} extras, and cards for trades and agents](/components) |
| Approval by a person | [Built in](https://docs.copilotkit.ai/human-in-the-loop) | [Cards and a check](/gated-actions). Your app carries it out |
| Where it runs | React, React Native, Vue, Angular | React, and [Angular for most of it](/angular) |
| On npm | Yes | As an alpha |
| Licence | [MIT](https://github.com/CopilotKit/CopilotKit) | Apache-2.0 |

## Choose CopilotKit when

- You are building the whole agent app, and want the chat, the runtime and shared state from one place.
- Your agent runs on LangGraph, Mastra, CrewAI, Pydantic AI or another framework it connects to.
- The agent has to stop and wait for a person in the middle of a run.
- You need something other people already use. Parergon is an alpha, and no product outside the project uses it yet.

## Choose Parergon when

- You already have a chat and an agent, and only want better answers inside it.
- No figure in a chart, table or KPI may be typed by the model, in every component and not only in those you set up that way.
- You want tool results laid out without a component or a template for each.

## Use them together

CopilotKit talks to agents over AG-UI, and Parergon reads part of AG-UI, so its message can be drawn from the same events. [How, and which events](/models-and-agents#from-an-ag-ui-agent). We have not tried the two in one app.

## How this was checked

We read CopilotKit's docs on 23 December 2026 and followed the links above. We did not build the same app in both, so this says nothing on speed or on how good the answers are. If something here is wrong or out of date, [tell us](https://github.com/Kesh3805/parergon/issues) and we will correct it.
