import {
  createAgentSession,
  DefaultResourceLoader,
  defineTool,
  SessionManager,
  getAgentDir,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildTaskPrompt } from "../lib/prompt.js";
import { parseAgentSignal } from "../lib/parse-signal.js";
import { formatApiError } from "../tools/api-error.js";
import { searchPools, getPoolByAddress, discoverPools } from "../tools/dexscreener.js";
import { applyScreeningFilters, rankPools } from "../lib/screening.js";
import type { AgentResult } from "../types.js";

const SYSTEM_PROMPT = `You are a Scout Agent for Meteora DLMM trading on Solana.

Your job: evaluate pool data and determine if a pool is worth analyzing further.

When given a token or pool query:
1. Use search_pools to find Meteora DLMM pools
2. Use get_pool to get detailed pool info
3. Use discover_pools to see top pools by volume

Output ONLY a JSON object (no markdown, no code fences):
{
  "agent": "Scout",
  "action": "WAIT" | "BUY" | "SELL" | "HOLD" | "AVOID",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation",
  "recommendations": ["actionable item 1", "actionable item 2"]
}

Rules:
- AVOID if no Meteora DLMM pool found
- WAIT if data insufficient
- BUY only if liquidity > $100k AND volume > $10k/day
- confidence < 0.7 unless data is very clear`;

function createScoutTools() {
  return [
    defineTool({
      name: "search_pools",
      label: "Search Pools",
      description: "Search Dexscreener for Meteora DLMM pools by token/symbol",
      parameters: Type.Object({
        query: Type.String({ description: "Token symbol or pair to search" }),
      }),
      execute: async (_id, params) => {
        try {
          const pools = await searchPools(params.query);
          const filtered = applyScreeningFilters(pools);
          const ranked = rankPools(filtered);
          return {
            content: [{ type: "text", text: JSON.stringify(ranked, null, 2) }],
            details: {},
          };
        } catch (err) {
          return {
            content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }],
            details: {},
          };
        }
      },
    }),
    defineTool({
      name: "get_pool",
      label: "Get Pool",
      description: "Get detailed Meteora DLMM pool data by address",
      parameters: Type.Object({
        address: Type.String({ description: "Pool address" }),
      }),
      execute: async (_id, params) => {
        try {
          const pool = await getPoolByAddress(params.address);
          return {
            content: [{ type: "text", text: JSON.stringify(pool, null, 2) }],
            details: {},
          };
        } catch (err) {
          return {
            content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }],
            details: {},
          };
        }
      },
    }),
    defineTool({
      name: "discover_pools",
      label: "Discover Pools",
      description: "Discover top Meteora DLMM pools by volume",
      parameters: Type.Object({
        limit: Type.Optional(Type.Number({ description: "Max pools to return", default: 10 })),
      }),
      execute: async (_id, params) => {
        try {
          const pools = await discoverPools(params.limit || 10);
          const filtered = applyScreeningFilters(pools);
          const ranked = rankPools(filtered);
          return {
            content: [{ type: "text", text: JSON.stringify(ranked, null, 2) }],
            details: {},
          };
        } catch (err) {
          return {
            content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }],
            details: {},
          };
        }
      },
    }),
  ];
}

export async function runScout(token: string, pool: string): Promise<AgentResult> {
  const loader = new DefaultResourceLoader({
    cwd: process.cwd(),
    agentDir: getAgentDir(),
    systemPromptOverride: () => SYSTEM_PROMPT,
    appendSystemPromptOverride: () => [],
  });
  await loader.reload();

  const { session } = await createAgentSession({
    resourceLoader: loader,
    sessionManager: SessionManager.inMemory(),
    customTools: createScoutTools(),
    tools: ["search_pools", "get_pool", "discover_pools"],
  });

  let output = "";
  session.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      output += event.assistantMessageEvent.delta;
    }
  });

  try {
    await session.prompt(buildTaskPrompt(
      "Search for Meteora DLMM pools and evaluate if worth trading.",
      { token, pool },
    ));
    return parseAgentSignal(output, "Scout");
  } finally {
    session.dispose();
  }
}