import { handle, type Env } from "./api.js";

export { Budget } from "./budget.js";
export default { fetch: handle } satisfies ExportedHandler<Env>;
