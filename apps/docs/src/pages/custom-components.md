## Add one

A component is a definition and a React component. The definition is what the engine enforces, so your component only ever gets props that passed.

::example custom-component

| In the definition | What it does |
|---|---|
| `type` | The name an answer uses. Starts with a capital |
| `props` | The shape of the props |
| `bindable` | Props that may be pointers |
| `requiresBinding` | Props that must be pointers. Put every figure here, and in `bindable` |
| `requiresBindings` | Props that are objects of pointers, such as the values of a sentence |
| `children` | `"none"`, `"any"`, or the list of components allowed inside |
| `urlProps` | Props checked as links |
| `actionProps` | Props that name an action |
| `a11y` | Which prop names it for a screen reader. A note for people and tools: put the name on your element yourself |

## Describe props your way

`s` is a small built-in schema. Any library that follows [Standard Schema](https://standardschema.dev), such as Zod or Valibot, works in its place. The check must be immediate: a schema that answers with a promise is refused.

## What your component receives

- `props`: checked, with every pointer already replaced by your value.
- `children`: drawn, in order.
- `state.get(key)` and `state.set(key, value)`: choices that filters elsewhere can read.
- `action(prop)`: the state of an action, and `run`, `confirm` and `cancel`.
- `node.bindings`: where each figure came from and its state, if you want to say more than "missing".

## When it fails

If a figure that `props` says is needed is missing, null or withheld, your component is not drawn and its text takes its place. To draw those states yourself, make the prop optional or use `s.nullableNumber()`.

If it throws, the engine shows `fallbackText`. Without one it uses the title, label, caption or text. The rest of the answer is not affected.

## Share one catalog

Make the catalog once, outside your components, and give the same object to the provider and to `registryFromCatalog` for the store.
