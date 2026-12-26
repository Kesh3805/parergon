Read this first if you are writing code that uses Parergon, or helping someone who is. All of the files below are made from the source when the site is built.

## Before you start

- **It is not on npm.** `npm install @parergon/react` will not work. Clone [the repository](https://github.com/Kesh3805/parergon), run `pnpm install` and `pnpm packs react`, then run the `npm install` line it prints in the app you work on. It is an alpha, so names may change.
- **Do not write figures into components.** In a chart, a table or a KPI, a figure is a pointer such as `{ "path": "/revenue" }` into data the app supplies. A plan with a typed one is refused.
- **Start with `describeData`.** If the task is to show a tool result, no model has to plan anything.
- **Import the styles.** `@parergon/react/styles.css`, once.

## Files

| Address | What is in it |
|---|---|
| [/agents/capabilities.json](https://parergon.ostriumlabs.org/agents/capabilities.json) | Version, entry points, what works and what does not, components, limits and error codes |
| [/agents/components.json](https://parergon.ostriumlabs.org/agents/components.json) | Every component with its props, its rules and an example |
| [/agents/recipes.json](https://parergon.ostriumlabs.org/agents/recipes.json) | The recipes below, with their code |
| [/agents/errors.json](https://parergon.ostriumlabs.org/agents/errors.json) | The error codes below |
| [/llms.txt](https://parergon.ostriumlabs.org/llms.txt) | A map of the docs |
| [/llms-full.txt](https://parergon.ostriumlabs.org/llms-full.txt) | All of the docs in one file |

Every page of the docs is also there as Markdown: add `index.md` to its address.

## Recipes

Each is whole, and a test runs it on every change. When its code changes, so does its version.

::recipes

## Tools over MCP

`https://parergon.ostriumlabs.org/mcp` is a server for the [Model Context Protocol](https://modelcontextprotocol.io), over HTTP. It only reads, needs no account, and keeps nothing you send it.

| Tool | What it does |
|---|---|
| `search_docs` | Finds parts of the docs, and gives their text and address |
| `get_component` | The props, rules and an example of one component |
| `validate_message` | Checks a message as the engine would. For each problem it gives the code, the place and the fix |
| `get_recipe` | The code and steps of one recipe |

In a client that takes a list of servers:

```json
{
  "mcpServers": {
    "parergon": {
      "type": "http",
      "url": "https://parergon.ostriumlabs.org/mcp"
    }
  }
}
```

Do not send it private data. `validate_message` needs the shape of an answer and not real figures.

## Error codes

`onDiagnostic` on the provider gives these, and so does `validate_message`.

::codes
