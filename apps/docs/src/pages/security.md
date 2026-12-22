## Who is trusted

Nothing a model or an agent writes is trusted. Your code, your data and your actions are. Data in a stream is trusted as yours, so only your server may write it: never forward an event a model wrote.

## What the engine checks

- **No code.** Answers are JSON. There is no `eval`, no HTML from the model, and no component that takes a script.
- **No typed figures** in props that must be pointers. Each component page marks them "Only from your data".
- **Links and images.** Only `https`, `http` and `mailto` links by default. `javascript:` is refused however it is disguised. Remote images in Markdown are blocked until you allow their origin, because an address can carry data out.
- **Calculations.** No number is typed into one. Where one rests on a control the model placed, it says "Rests on suggested values" until the reader sets it.
- **Units that rescale.** One that divides by a hundred is refused unless the field is named as cents or you list it (`cents` on the React provider and in Angular, `policy.cents` elsewhere). A chart or an analysis of several fields needs all of them to be.
- **Actions.** Only names you registered, with payloads that fit your `schema`. Without one, any payload reaches your handler, except one that points at data that is not there. A question you wrote as fixed words is shown with what will be sent.
- **Gated actions.** What a card says will change comes only from your server's plan. A plan with a part that has no place on the card is refused. [Your server still has to check](/gated-actions#on-your-server) the plan, its time and its key.
- **Size.** Nodes, depth, text, changes and waiting events all have [limits](/protocol#limits).
- **Pointers.** They cannot reach `__proto__` or anything your data does not own.
- **Logs.** Diagnostics hold codes and places, never your values.

## What it does not check

- **Sentences.** A model can write a false number in text, a label, a title, a unit, a column name, an option or the source of a `Citation`, or as where a slider starts and ends. Only props that must be pointers are protected.
- **Meaning.** A pointer can be the wrong one. A KPI labelled "Profit" can point at revenue. Descriptors avoid that, because the label is yours.
- **Your data.** If you copy a model's output into your data, it becomes trusted. Do not.

## What stays your job

- Decide who may do what, on your server. A question before an action is not permission.
- Choose what data a message gets. Anything you pass can be shown to that reader.
- Use `suppressed` for values that must not appear, or better, do not send them to the browser.

## Report a problem

See [SECURITY.md](https://github.com/Kesh3805/parergon/blob/main/SECURITY.md). The full list of threats and their tests is in the [threat model](https://github.com/Kesh3805/parergon/blob/main/docs/genesis/THREAT_MODEL.md). No one outside the project has audited it yet.
