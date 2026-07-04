import {
  createAgentSession,
  DefaultResourceLoader,
  defineTool,
  SessionManager,
  getAgentDir,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildTaskPrompt, formatPriorSignal } from "../lib/prompt.js";
import { parseAgentSignal } from "../lib/parse-signal.js";
import { formatApiError } from "../tools/api-error.js";
import { searchPools, getPoolByAddress } from "../tools/dexscreener.js";
import { getTokenPrice } from "../tools/jupiter.js";
import type { AgentResult, PriorSignalContext } from "../types.js";

const SYSTEM_PROMPT = `You are an Analyst Agent for Meteora DLMM trading on Solana.

Your job: deep-dive into pool metrics — TVL, volume, fee efficiency, bin step, liquidity distribution.

When given pool data:
1. Evaluate TVL vs volume ratio (fee efficiency)
2. Check bin step (lower = tighter range = more fees but more IL risk)
3. Assess liquidity depth and sustainability
4. Use get_token_price for token price cross-check when mint is known

Output ONLY a JSON object (no markdown, no code fences):
{
  "agent": "Analyst",
  "action": "WAIT" | "BUY" | "SELL" | "HOLD" | "AVOID",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation with key metrics",
  "recommendations": ["actionable item 1", "actionable item 2"]
}

Rules:
- AVOID if TVL < $10k or volume < $1k/day
- BUY only if fee/TVL ratio > 0.5% AND bin step 1-10
- Penalize confidence if data is stale or incomplete`;

function createAnalystTools() {
  return [
    defineTool({
      name: "search_pools",
      label: "Search Pools",
      description: "Search for Meteora DLMM pools",
      parameters: Type.Object({ query: Type.String() }),
      execute: async (_id, params) => {
        try {
          const pools = await searchPools(params.query);
          return { content: [{ type: "text", text: JSON.stringify(pools, null, 2) }], details: {} };
        } catch (err) {
          return { content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }], details: {} };
        }
      },
    }),
    defineTool({
      name: "get_pool",
      label: "Get Pool",
      description: "Get detailed pool data by address",
      parameters: Type.Object({ address: Type.String() }),
      execute: async (_id, params) => {
        try {
          const pool = await getPoolByAddress(params.address);
          return { content: [{ type: "text", text: JSON.stringify(pool, null, 2) }], details: {} };
        } catch (err) {
          return { content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }], details: {} };
        }
      },
    }),
    defineTool({
      name: "get_token_price",
      label: "Get Token Price",
      description: "Get token price from Jupiter by mint address",
      parameters: Type.Object({ mint: Type.String({ description: "Token mint address" }) }),
      execute: async (_id, params) => {
        try {
          const price = await getTokenPrice(params.mint);
          return {
            content: [{ type: "text", text: JSON.stringify({ mint: params.mint, price }) }],
            details: {},
          };
        } catch (err) {
          return { content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }], details: {} };
        }
      },
    }),
  ];
}

export async function runAnalyst(
  token: string,
  pool: string,
  scoutSignal: PriorSignalContext,
): Promise<AgentResult> {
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
    customTools: createAnalystTools(),
    tools: ["search_pools", "get_pool", "get_token_price"],
  });

  let output = "";
  session.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      output += event.assistantMessageEvent.delta;
    }
  });

  try {
    await session.prompt(buildTaskPrompt(
      "Provide deep metric analysis for the pool.",
      { token, pool, scout_signal: formatPriorSignal(scoutSignal) },
    ));
    return parseAgentSignal(output, "Analyst");
  } finally {
    session.dispose();
  }
}