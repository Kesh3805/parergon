| | OpenUI | Parergon |
|---|---|---|
| What the model writes | [OpenUI Lang](https://www.openui.com/docs/openui-lang), a short language of its own | JSON that names components |
| Where figures come from | Typed by the model, or from a tool the page calls with [`Query()`](https://www.openui.com/docs/openui-lang/queries-mutations) | Always a pointer into your data, in charts, tables and KPIs. A typed one is refused |
| With no model | [Dashboards](https://www.openui.com/docs/dashboards/how-it-works) run again without one, once a model has written them | [Automatic mode](/automatic) lays a result out from its shape |
| When part of it is wrong | [The part is dropped](https://www.openui.com/docs/openui-lang) and the rest is drawn. [A hosted repair service](https://www.openui.com/docs/autofix) can mend it | The whole plan is refused, and the text stays. Your server can ask again with the reasons |
| Where it runs | [React, React Native, Vue, Svelte, Angular, SwiftUI, Jetpack Compose, and chat apps such as Slack and Teams](https://www.openui.com/docs/surfaces) | React, and [Angular for most of it](/angular) |
| Chat window | [Yes](https://www.openui.com/docs/api-reference/react-ui) | No. You bring your own |
| Dark theme | [Yes](https://www.openui.com/docs/dashboards/render) | Yes |
| On npm | Yes | As an alpha |
| Licence | [MIT](https://github.com/thesysdev/openui) | Apache-2.0 |

## Choose OpenUI when

- You need native mobile apps, or answers inside Slack, Teams or WhatsApp.
- You want a finished chat window, or dashboards that fetch their own data.
- You want a hosted service for [production](https://www.openui.com/docs/production), with repair and monitoring.
- You need something other people already use. Parergon is an alpha, and no product outside the project uses it yet.

## Choose Parergon when

- No figure in a chart, table or KPI may be one the model typed. OpenUI can take figures from your tools too. We did not find a setting in its docs that refuses the typed ones.
- You have tool results and want them laid out with no model, and no template for each.
- You already have a chat, and want to draw answers inside it.

## How this was checked

We read OpenUI's docs on 23 December 2026 and followed the links above. We did not build the same app in both, so this says nothing on speed or on how good the answers are. OpenUI has [its own comparison](https://www.openui.com/docs/openui-lang/comparison) with other formats. If something here is wrong or out of date, [tell us](https://github.com/Kesh3805/parergon/issues) and we will correct it.
