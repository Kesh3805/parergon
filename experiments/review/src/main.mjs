#!/usr/bin/env node
/**
 * `node main.mjs --practice` for the made-up repository. `node main.mjs --github` for GitHub's own server where GitHub runs it, with
 * GITHUB_TOKEN and PARERGON_REPOSITORIES, the only ones it may change. Or `node main.mjs <command that starts GitHub's server>`.
 * What is proposed and signed is kept in a folder, by default ".parergon-review" in the person's own.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { front } from "./front.mjs";
import { github } from "./github.mjs";
import { practice } from "./practice.mjs";

const args = process.argv.slice(2);
const folder = process.env.PARERGON_REVIEW_FOLDER || join(homedir(), ".parergon-review");
const page = process.env.PARERGON_REVIEW_PAGE ? process.env.PARERGON_REVIEW_PAGE : new URL("./review.html", import.meta.url);
if (!args.length) { process.stderr.write("Say which server to start, or --practice\n"); process.exit(2); }

const wanted = process.env.PARERGON_REPOSITORIES?.split(/[\s,]+/).filter(Boolean);
let client = new Client({ name: "parergon-review", version: "0.0.0" });
if (args[0] === "--practice") {
  const [here, there] = InMemoryTransport.createLinkedPair();
  await practice({ file: join(folder, "practice.json"), pause: 180, grows: true }).server.connect(there);
  await client.connect(here);
} else if (args[0] === "--github") client = github({ token: process.env.GITHUB_TOKEN?.trim(), url: process.env.PARERGON_GITHUB_URL });
else await client.connect(new StdioClientTransport({ command: args[0], args: args.slice(1), env: process.env, stderr: "inherit" }));
const { server } = front({ client, html: () => readFileSync(page, "utf8"), folder: join(folder, "proposals"), only: args[0] === "--practice" ? undefined : (wanted ?? (args[0] === "--github" ? [] : undefined)) });
server.onclose = () => void client.close().finally(() => process.exit(0));
await server.connect(new StdioServerTransport());
