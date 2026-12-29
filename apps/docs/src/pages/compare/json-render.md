| | json-render | Parergon |
|---|---|---|
| What the model writes | [JSON, one change to a line](https://json-render.dev/docs/streaming) | JSON that names components |
| Where figures come from | [Typed, or from a state](https://json-render.dev/docs/data-binding) that the model or your app fills | Always a pointer into your data, in charts, tables and KPIs. A typed one is refused |
| Sample data | The [default rules for React](https://github.com/vercel-labs/json-render/blob/main/packages/react/src/schema.ts) ask the model to include realistic sample data. You can write your own rules | None. A figure that is not in your data is not shown |
| Ready-made components | [36 on shadcn/ui](https://json-render.dev/docs/api/shadcn), with a table and form inputs. Charts are in other packages | [{{count}} by default](/components), with charts, tables and forms |
| With no model | You write the JSON | [Automatic mode](/automatic) lays a result out from its shape |
| Where it runs | [React, Vue, Svelte, Solid and React Native. Also PDF, email, video, images and the terminal](https://json-render.dev/llms.txt) | React, and [Angular for most of it](/angular) |
| On npm | Yes | As an alpha |
| Licence | [Apache-2.0](https://github.com/vercel-labs/json-render) | Apache-2.0 |

## Choose json-render when

- You have your own components, and want a model to arrange them.
- The same catalog has to make a web page, a PDF, an email or a native screen.
- The model should invent the content, as in a mock-up or a first draft of a page.
- You need something other people already use. Parergon is an alpha, and no product outside the project uses it yet.

## Choose Parergon when

- The answer is about real data, and an invented figure would do harm.
- You want charts and tables ready, with a table of the figures behind each chart.
- You want tool results laid out with no model.

## How this was checked

We read json-render's docs and its source on 23 December 2026 and followed the links above. We did not build the same app in both, so this says nothing on speed or on how good the answers are. It also has [an experimental mode](https://json-render.dev/docs/jev) that keeps some values away from the model, and we did not try it. If something here is wrong or out of date, [tell us](https://github.com/Kesh3805/parergon/issues) and we will correct it.
