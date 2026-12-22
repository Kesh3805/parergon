Parergon turns an AI's answer into something you can work with: change a number, ask a follow-up, and the same answer grows. The [front page](https://parergon.ostriumlabs.org/) has one to try. Below is a smaller one, arriving.

::live streaming

Press "Stream it again" to watch it arrive. The words, the total and the chart come as a list of events. The total is a sum over six rows from the app, not a number a model wrote.

## What it does

- **A model picks the components.** It can use a chart, a table, a form or a component of your own, and it arranges them.
- **Your data fills them.** A figure is a pointer into data your app supplied. If a model types a number into a KPI, that plan is refused. The text and any other plans stay.
- **It all streams.** Text, components and data arrive in order. A lost or repeated event does not break the page.
- **No code from the model runs.** Answers are JSON that is checked against a list you control.

## What it does not do

It does not call a model, host anything, or check what a model writes in plain sentences. If a sentence says revenue doubled, Parergon shows that sentence. [Security](/security) says exactly where the line is.

## Where to go next

- [Quick start](/quick-start): a first answer, in one file.
- [How it works](/how-it-works): the idea in five minutes, with a refusal you can see.
- [Models and agents](/models-and-agents): how to get a plan out of a model.
- [Components](/components): every one of them, live.
- [Status](/status): what is missing. Parergon is not on npm yet.
