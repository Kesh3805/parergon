/** The site map: what is in the side column, in order. */
export const SITE = "https://parergon.ostriumlabs.org/";
export const REPO = "https://github.com/Kesh3805/parergon";

export interface Page {
  /** Path under the docs, without slashes at the ends. "" is the front page. */
  readonly path: string;
  readonly title: string;
  readonly description: string;
  /** Its heading and its title in search results, when the name in the side column is too short to say it. */
  readonly heading?: string;
}

/** Pages that are at the root of the site and not under docs/. */
export const AT_ROOT: readonly string[] = ["agents"];

export const GROUPS: readonly { readonly title: string; readonly pages: readonly Page[] }[] = [
  {
    title: "Start",
    pages: [
      { path: "", title: "Introduction", description: "Your assistant writes about revenue. Parergon shows the chart, the total and a button to act on it, inside your own React or Angular app. The model chooses what to show. The figures in every chart, table and KPI come from your data." },
      { path: "quick-start", title: "Quick start", description: "Show a first answer, with a figure from your own data." },
      { path: "how-it-works", title: "How it works", description: "What a model may decide, what it may not, and what happens when it tries." },
    ],
  },
  {
    title: "Guides",
    pages: [
      { path: "data", title: "Data and figures", description: "Point components at your data, filter and total it, work figures out, share a selection, and say where it comes from." },
      { path: "automatic", title: "Automatic mode", description: "Turn a tool result into a KPI or a chart with no model involved." },
      { path: "charts-in-ai-chat", title: "Charts in an AI chat", heading: "How to draw charts in an AI chat in React", description: "Keep the figures in your app and let the answer point at them. Pass a tool's result to `ParergonMessage`, and it draws a total, a chart or a table from the shape of the data, beside the text as it streams." },
      { path: "ai-sdk-tool-results", title: "AI SDK tool results", heading: "Turn AI SDK tool results into interfaces", description: "Read the message with `fromUIMessage`, name the tools you trust, and give both to `ParergonMessage`. Each result becomes figures, a chart or a table, with no component written for that tool." },
      { path: "mcp-tool-results", title: "MCP tool results", heading: "Show MCP tool results as interfaces", description: "Give what an MCP tool returned to `ToolAnswer`, envelope and all. It draws the data inside as figures, charts and tables, in React or Angular, with no component written for that tool." },
      { path: "ask", title: "Questions about data", heading: "Answer questions about data in a chat", description: "The model says what a question means. The figures, the sentence and the chart are worked out from your rows, which are not sent to it." },
      { path: "business-cards", title: "Business cards", description: "Cards made for one trade, filled from a path, and a card the model designs itself." },
      { path: "agent-cards", title: "Agent cards", description: "Sources, plans, runs and approvals: cards for an assistant that works on its own." },
      { path: "hard-cases", title: "Hard cases", description: "Long names, missing figures, a loss, a refusal: one answer with nothing easy in it." },
      { path: "streaming", title: "Streaming", description: "Show an answer while it arrives, and keep it current afterwards." },
      { path: "runs", title: "Runs and artifacts", description: "Hold a place for a chart before its data arrives, show the work while it runs, and pick up after a reload." },
      { path: "charts", title: "Charts", description: "One checked description of a chart, drawn in SVG or Canvas, with a table and keys for every reader." },
      { path: "workspace", title: "Workspace", description: "Scroll a large table, sort and select it, and turn a selection on a table or a chart into a question." },
      { path: "angular", title: "Angular", description: "The same answers in an Angular app: every component and card, automatic layout, server rendering, and your own components in place of ours." },
      { path: "models-and-agents", title: "Models and agents", description: "Tell a model what it can use, and read answers from the AI SDK, A2UI or AG-UI." },
      { path: "actions", title: "Actions", description: "Let an answer ask for something to be done, while your app keeps the decision." },
      { path: "gated-actions", title: "Gated actions", description: "Show exactly what an action would change, and carry out only the plan that was read and approved." },
      { path: "follow-ups", title: "Follow-up questions", description: "Tell the model what the reader changed in its answer, so the next one is about what is on the screen." },
      { path: "custom-components", title: "Your own components", description: "Add a component to the catalog, with rules the engine enforces." },
      { path: "your-design-system", title: "Your design system", description: "Draw every answer with the components your app already has. Connect them once, and new tool results need no new code." },
      { path: "experience", title: "Motion and feel", description: "Choose how quietly or expressively answers move, per part of your app, with the reader's setting always first." },
      { path: "theming", title: "Theming", description: "Give answers your colours, type and corners, in light and dark." },
      { path: "troubleshooting", title: "Troubleshooting", description: "What to check when part of an answer is missing." },
    ],
  },
  {
    title: "Reference",
    pages: [
      { path: "components", title: "Components", description: "Every built-in component, drawn by the engine. Open one to use it and see its rules." },
      { path: "agents", title: "For coding agents", heading: "Parergon for coding agents", description: "What a coding agent needs to use Parergon correctly: files to read, tested recipes, tools over MCP, and every error code with its fix." },
      { path: "api", title: "API", description: "The provider, the message, the store and the helpers." },
      { path: "protocol", title: "Protocol", description: "Events, surfaces, bindings, limits and diagnostics." },
      { path: "security", title: "Security", description: "What is trusted, what is checked, and what stays your job." },
      { path: "accessibility", title: "Accessibility", description: "What the components do for keyboards, screen readers, contrast and motion." },
      { path: "status", title: "Status", description: "What works today, what is missing, and what nobody has tested yet." },
    ],
  },
  {
    title: "Compare",
    pages: [
      { path: "compare/openui", title: "OpenUI", heading: "Parergon and OpenUI", description: "Both draw an interface a model describes, while it streams. Choose OpenUI for native apps, chat apps such as Slack, or a hosted service. Choose Parergon when no figure in a chart may be typed by a model, or when tool results should be laid out without one." },
      { path: "compare/assistant-ui", title: "assistant-ui", heading: "Parergon and assistant-ui", description: "assistant-ui is the chat: thread, composer and runtime. Parergon draws what goes in it. You can use both, with Parergon for the tool results that have no component of their own." },
      { path: "compare/copilotkit", title: "CopilotKit", heading: "Parergon and CopilotKit", description: "CopilotKit is a whole frontend for agents: chat, runtime and shared state. Parergon only draws the answer, so choose it when you have the rest and want figures that always come from your data." },
      { path: "compare/a2ui", title: "A2UI", heading: "Parergon and A2UI", description: "A2UI is an open format that agents and apps on several platforms can share. Parergon is an SDK for React and Angular with charts and tables ready to use, and it can draw part of A2UI." },
      { path: "compare/json-render", title: "json-render", heading: "Parergon and json-render", description: "json-render lets a model arrange your own components, on many kinds of output. Parergon is for answers about real data in React and Angular: it brings the components, and refuses a figure the model typed." },
    ],
  },
];
export const PAGES = GROUPS.flatMap((g) => g.pages);
