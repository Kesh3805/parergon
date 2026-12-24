/** The site map: what is in the side column, in order. */
export const SITE = "https://parergon.ostriumlabs.org/";
export const REPO = "https://github.com/Kesh3805/parergon";

export interface Page {
  /** Path under the docs, without slashes at the ends. "" is the front page. */
  readonly path: string;
  readonly title: string;
  readonly description: string;
}

export const GROUPS: readonly { readonly title: string; readonly pages: readonly Page[] }[] = [
  {
    title: "Start",
    pages: [
      { path: "", title: "Introduction", description: "Your assistant writes about revenue. Parergon shows the chart, the total and a button to act on it, inside your own React app. The model chooses what to show. The figures in every chart, table and KPI come from your data." },
      { path: "quick-start", title: "Quick start", description: "Show a first answer, with a figure from your own data." },
      { path: "how-it-works", title: "How it works", description: "What a model may decide, what it may not, and what happens when it tries." },
    ],
  },
  {
    title: "Guides",
    pages: [
      { path: "data", title: "Data and figures", description: "Point components at your data, filter and total it, work figures out, share a selection, and say where it comes from." },
      { path: "automatic", title: "Automatic mode", description: "Turn a tool result into a KPI or a chart with no model involved." },
      { path: "business-cards", title: "Business cards", description: "Cards made for one trade, filled from a path, and a card the model designs itself." },
      { path: "agent-cards", title: "Agent cards", description: "Sources, plans, runs and approvals: cards for an assistant that works on its own." },
      { path: "hard-cases", title: "Hard cases", description: "Long names, missing figures, a loss, a refusal: one answer with nothing easy in it." },
      { path: "streaming", title: "Streaming", description: "Show an answer while it arrives, and keep it current afterwards." },
      { path: "runs", title: "Runs and artifacts", description: "Hold a place for a chart before its data arrives, show the work while it runs, and pick up after a reload." },
      { path: "charts", title: "Charts", description: "One checked description of a chart, drawn in SVG or Canvas, with a table and keys for every reader." },
      { path: "workspace", title: "Workspace", description: "Scroll a large table, sort and select it, and turn a selection on a table or a chart into a question." },
      { path: "angular", title: "Angular", description: "The same answers in an Angular app: automatic layout, the built-in components, and the entries for grids, charts, runs and gated actions." },
      { path: "models-and-agents", title: "Models and agents", description: "Tell a model what it can use, and read answers from the AI SDK, A2UI or AG-UI." },
      { path: "actions", title: "Actions", description: "Let an answer ask for something to be done, while your app keeps the decision." },
      { path: "gated-actions", title: "Gated actions", description: "Show exactly what an action would change, and carry out only the plan that was read and approved." },
      { path: "custom-components", title: "Your own components", description: "Add a component to the catalog, with rules the engine enforces." },
      { path: "experience", title: "Motion and feel", description: "Choose how quietly or expressively answers move, per part of your app, with the reader's setting always first." },
      { path: "theming", title: "Theming", description: "Give answers your colours, type and corners, in light and dark." },
      { path: "troubleshooting", title: "Troubleshooting", description: "What to check when part of an answer is missing." },
    ],
  },
  {
    title: "Reference",
    pages: [
      { path: "components", title: "Components", description: "Every built-in component, drawn by the engine. Open one to use it and see its rules." },
      { path: "api", title: "API", description: "The provider, the message, the store and the helpers." },
      { path: "protocol", title: "Protocol", description: "Events, surfaces, bindings, limits and diagnostics." },
      { path: "security", title: "Security", description: "What is trusted, what is checked, and what stays your job." },
      { path: "accessibility", title: "Accessibility", description: "What the components do for keyboards, screen readers, contrast and motion." },
      { path: "status", title: "Status", description: "What works today, what is missing, and what nobody has tested yet." },
    ],
  },
];
export const PAGES = GROUPS.flatMap((g) => g.pages);
