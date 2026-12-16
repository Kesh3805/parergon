## The line

Everything from a model, an agent or a stream's plan is treated as hostile. Your code, your data and your actions are trusted. The person reading is trusted for their own session.

## What the engine checks

- **No code.** Answers are JSON. There is no `eval`, no HTML from the model, and no component that takes a script.
- **No typed figures** in props that must be pointers. Each component page marks them "Only from your data".
- **Links and images.** Only `https`, `http` and `mailto` links by default. `javascript:` is refused however it is disguised. Remote images in Markdown are blocked until you allow their origin, because an address can carry data out.
- **Actions.** Only names you registered, with payloads that fit your schema.
- **Size.** Nodes, depth, text, changes and waiting events all have [limits](/protocol#limits).
- **Pointers.** They cannot reach `__proto__` or anything your data does not own.
- **Logs.** Diagnostics hold codes and places, never your values.

## What it does not check

- **Sentences.** A model can write a false number in text, a label, a title or a unit, or as the ends of a slider. Only props that must be pointers are protected.
- **Meaning.** A pointer can be the wrong one. A KPI labelled "Profit" can point at revenue. Descriptors avoid that, because the label is yours.
- **Your data.** If you copy a model's output into your data, it becomes trusted. Do not.

## What stays your job

- Decide who may do what, on your server. A question before an action is not permission.
- Choose what data a message gets. Anything you pass can be shown to that reader.
- Use `suppressed` for values that must not appear, or better, do not send them to the browser.

## Report a problem

Open an [issue](https://github.com/Kesh3805/parergon/issues). The full list of threats and their tests is in the [threat model](https://github.com/Kesh3805/parergon/blob/main/docs/genesis/THREAT_MODEL.md). No one outside the project has audited it yet.
