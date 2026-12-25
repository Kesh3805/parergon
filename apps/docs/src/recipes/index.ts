/**
 * Ways to put Parergon in an app, each one whole. `test/recipes.test.tsx` runs every file listed here, and fails when
 * a recipe changes and its version does not.
 */
export interface Recipe {
  readonly id: string;
  /** Goes up when the code or the steps change: the last number for a fix, the middle one for more, the first when old code must change. */
  readonly version: string;
  readonly title: string;
  /** When to choose it. */
  readonly use: string;
  readonly files: readonly string[];
  readonly steps: readonly string[];
  /** Other packages the test ran it with. */
  readonly testedWith?: { readonly [name: string]: string };
}

export const RECIPES: readonly Recipe[] = [
  {
    id: "tool-result",
    version: "1.1.0",
    title: "Draw a tool result with no model in the layout",
    use: "You have JSON from a tool, an API or a query, and want figures, charts and tables beside the text. Start here.",
    files: ["Answer.tsx"],
    steps: ["Pass the model's text and the tool's result to `Answer`.", "The result has to be plain JSON. Turn dates into text first.", "Print `readResult(result).descriptors` once and read it. If a label or a unit is wrong, correct the list and pass that instead."],
  },
  {
    id: "ai-sdk",
    version: "1.1.0",
    title: "Tool results in a chat on the AI SDK",
    use: "Your chat uses `useChat`, and its tools return data worth showing.",
    files: ["route.ts", "Chat.tsx"],
    steps: ["Serve `answer(request, model)` at `/api/chat`, with the model of your provider.", "Name each tool whose results may be shown in `tools`. Results of any other tool are left out.", "Render `Chat`."],
    testedWith: { ai: "7.1.10", "@ai-sdk/react": "4.0.206", zod: "4.1.13" },
  },
  {
    id: "ask-data",
    version: "1.0.0",
    title: "Questions about data, answered from its rows",
    use: "People ask your chat about data that is too large or too important for a model to work out itself.",
    files: ["route.ts", "Chat.tsx"],
    steps: ["Serve `answer(request, model)` at `/api/chat`, with the model of your provider.", "Put `toModelOutput: desk.shows(name)` on each tool whose rows may be asked about. The model then sees its fields and not its rows, and the rows still go to the page.", "Render `Chat`."],
    testedWith: { ai: "7.1.10", "@ai-sdk/react": "4.0.206", zod: "4.1.13" },
  },
  {
    id: "model-plan",
    version: "1.0.0",
    title: "Let a model choose the components",
    use: "The layout should depend on the question, and not only on the data.",
    files: ["server.ts", "Answer.tsx"],
    steps: ["Write `say(rules, turns, signal)`: your call to a model. `rules` is the system prompt, and `turns` go from user to assistant and back.", "Send each event that `answer` gives to the browser, in order.", "Pass each one to `receive`, and render `Answer` with the same message id."],
  },
  {
    id: "own-component",
    version: "1.0.0",
    title: "Add a component of your own",
    use: "An answer needs something the catalog does not have.",
    files: ["Seats.tsx"],
    steps: ["Describe the props, and list in `requiresBinding` the ones that must come from your data.", "Add it to a catalog, and give that catalog to everything that asks for one.", "A plan can now name it, as it names any other component."],
  },
];
