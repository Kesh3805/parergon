/** Review is written in JavaScript. This is as much of it as the page uses. */
declare module "virtual:review-page" {
  const html: string;
  export default html;
}
declare module "@parergon/review/page" {
  export function reviewPage(): Promise<string>;
}
declare module "@parergon/review/front" {
  import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
  import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
  export const VIEW: string;
  export function front(o: { client: Client; html: () => string; folder: string }): { server: Server };
}
declare module "@parergon/review/practice" {
  import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
  export const REPO: string;
  export interface Issue { readonly number: number; readonly title: string; readonly labels: readonly string[]; readonly state: string; readonly state_reason?: string }
  export function practice(o: { file: string; pause?: number }): { server: Server; hooks: { wrote?: () => void }; all: () => readonly Issue[] };
}
