"use client";
/**
 * Cards for what an assistant does besides answering: research, plans and runs, approvals, automations, memory and
 * files. Six packs, so a model hears only of those it needs. The records come from your app, as every figure does.
 */
import type { Catalog } from "../types.js";
import { approvalPack } from "./approvals.js";
import { automationPack } from "./automations.js";
import { filePack } from "./files.js";
import { memoryPack } from "./memory.js";
import { researchPack } from "./research.js";
import type { AgentPack } from "./shared.js";
import { workPack } from "./work.js";

export { approvalPack, automationPack, filePack, memoryPack, researchPack, workPack, type AgentPack };
export const agentPacks = Object.freeze({ research: researchPack, work: workPack, approvals: approvalPack, automations: automationPack, memory: memoryPack, files: filePack });
export type AgentPackName = keyof typeof agentPacks;
/** Every card made for an agent, in one catalog. */
export const agentCatalog: Catalog = Object.freeze(Object.fromEntries(Object.values(agentPacks).flatMap((p) => p.own.map((name) => [name, p.catalog[name]!]))));
