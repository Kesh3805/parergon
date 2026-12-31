/**
 * Review as it runs in Claude Desktop, all of it in this page: the server that stands before GitHub's, a made-up
 * repository in GitHub's place, and the chat app's end of the bridge to the list. Only the model is recorded.
 */
import { AppBridge, PostMessageTransport, type McpUiHostContext } from "@modelcontextprotocol/ext-apps/app-bridge";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { front, VIEW } from "@parergon/review/front";
import { practice, REPO, type Issue } from "@parergon/review/practice";
import page from "virtual:review-page";

export type { Issue };

export interface Chat {
  /** Puts the list into a frame. The frame may load nothing and sees nothing of this page. */
  readonly show: (frame: HTMLIFrameElement, context: McpUiHostContext) => Promise<void>;
  readonly look: (context: McpUiHostContext) => void;
  /** What somebody else does in the repository meanwhile, past Review. */
  readonly meddle: (issue: number, label: string) => Promise<void>;
  readonly end: () => void;
}

const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:">`;

async function joined(server: Server): Promise<Client> {
  const client = new Client({ name: "parergon-showcase", version: "0.0.0" });
  const [here, there] = InMemoryTransport.createLinkedPair();
  await server.connect(there);
  await client.connect(here);
  return client;
}

export async function open(input: Record<string, unknown>, on: { readonly issues: (all: readonly Issue[]) => void; readonly told: (text: string) => void }): Promise<Chat> {
  const home = crypto.randomUUID();
  const repository = practice({ file: `${home}/practice.json`, pause: 110 });
  const tell = () => on.issues(structuredClone(repository.all()));
  repository.hooks.wrote = tell;
  tell();
  const behind = await joined(repository.server);
  const claude = await joined(front({ client: behind, html: () => page, folder: `${home}/proposals` }).server);
  const [result, { contents }] = await Promise.all([claude.callTool({ name: "propose_changes", arguments: input }), claude.readResource({ uri: VIEW })]);
  let bridge: AppBridge | undefined;
  return {
    show: async (frame, hostContext) => {
      const b = (bridge = new AppBridge(null, { name: "Parergon showcase", version: "0.0.0" }, { serverTools: {}, updateModelContext: { text: {} } }, { hostContext }));
      // Before the list is drawn its page is nearly empty and says so. To follow that would fold the frame up and out again under the reader's hand.
      const drawn = new Promise<void>((done) => { b.onsizechange = ({ height }) => { if (!height || height < 120) return; frame.style.height = `${height}px`; done(); }; });
      b.onupdatemodelcontext = async ({ content }) => { const said = content?.[0]; if (said?.type === "text") on.told(said.text); return {}; };
      b.oncalltool = async (params) => (await claude.callTool(params)) as CallToolResult;
      const ready = new Promise<void>((done) => { b.oninitialized = () => done(); });
      await b.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
      frame.srcdoc = String((contents[0] as { text: string }).text).replace("<head>", () => `<head>${CSP}`);
      await ready;
      await b.sendToolInput({ arguments: input });
      await b.sendToolResult(result as CallToolResult);
      await drawn;
    },
    look: (context) => bridge?.setHostContext(context),
    meddle: async (n, label) => {
      const [owner, repo] = REPO.split("/");
      const issue = repository.all().find((i) => i.number === n)!;
      await behind.callTool({ name: "issue_write", arguments: { method: "update", owner, repo, issue_number: n, labels: [...issue.labels, label] } });
    },
    end: () => { void bridge?.close(); void claude.close(); void behind.close(); },
  };
}
