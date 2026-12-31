/** GitHub's own server, where GitHub runs it. Nothing has to be installed, and the token goes there and nowhere else. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export const GITHUB = "https://api.githubcopilot.com/mcp/";
/** GitHub is asked for these and gives no others. */
export const TOOLS = ["list_issues", "search_issues", "issue_read", "list_label", "get_label", "get_file_contents", "issue_write"];

/** Connects when it is first needed, and again after the connection was lost. Only what reads is asked a second time. */
export function github({ token, url = GITHUB }) {
  let live = null;
  const open = () => (live ??= (async () => {
    if (!token) throw new Error("There is no GitHub token. Put one in the settings of this extension");
    const client = new Client({ name: "parergon-review", version: "0.0.0" });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}`, "X-MCP-Tools": TOOLS.join(",") } } }));
    } catch (e) {
      if (e.code === 401 || e.code === 403 || /unauthori[sz]ed|invalid.?token|Authorization header/i.test(e.message)) throw new Error("GitHub did not take the token. Make a new one and put it in the settings of this extension");
      throw new Error("GitHub could not be reached");
    }
    client.onclose = () => { live = null; };
    return client;
  })().catch((e) => { live = null; throw e; }));
  const twice = async (does) => {
    try { return await does(await open()); } catch (e) {
      const was = live;
      if (!was) throw e;
      live = null;
      void was.then((c) => c.close()).catch(() => {});
      return does(await open());
    }
  };
  return {
    listTools: (p) => twice((c) => c.listTools(p)),
    request: (req, schema, options) => (req.params.name === "issue_write" ? open().then((c) => c.request(req, schema, options)) : twice((c) => c.request(req, schema, options))),
    close: async () => { await live?.then((c) => c.close()).catch(() => {}); },
  };
}
