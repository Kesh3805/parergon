## Two sources, kept apart

An answer is built from two things. One comes from a model and is never trusted. The other comes from your app and is.

| | From the model | From your app |
|---|---|---|
| **What it is** | Text, and a plan: which components, in what order | Data, the component list, actions |
| **How it arrives** | Events, in any condition | Your code |
| **If it is wrong** | Refused, with a reason | Shown as you gave it |

The plan does not contain figures. Where a figure belongs, it holds a pointer such as `{ "path": "/revenue" }`, and the engine looks that up in your data.

## See one refused

Here are two KPIs. The first points at your data. In the second, the model typed a number.

::example refused

The second never reaches the page. This is a rule of the component, not a guess about the number: `Kpi` says its value must be a pointer, so a typed value is refused even when it happens to be right.

## What happens to an answer

1. **Events come in.** They are put in order. Repeats are ignored, and a gap waits for what is missing.
2. **The plan is checked.** Unknown components, typed figures, unsafe links, actions you did not register and plans that are too large are refused.
3. **Pointers are looked up.** Each ends in one of six states, such as present, missing or withheld. See [Data and figures](/data#when-there-is-no-figure).
4. **React draws it.** If one component throws, its place is taken by its text and the others carry on.

When a later event changes one figure, only what uses that figure is drawn again.

## Who plans

You can choose for each message:

- **Nobody.** Pass a string, and it is a Markdown renderer.
- **Parergon.** Describe your data, and fixed rules pick the components. The same data always gives the same answer. This is [automatic mode](/automatic).
- **A model.** It sends the plan, and you stream it in. See [Streaming](/streaming).
