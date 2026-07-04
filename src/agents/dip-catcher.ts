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
import { getPoolByAddress, searchPools } from "../tools/dexscreener.js";
import { getPriceHistory, analyzePriceHistory } from "../tools/birdeye.js";
import type { AgentResult, PriorSignalContext } from "../types.js";

const SYSTEM_PROMPT = `You are a Dip Catcher Agent for Meteora DLMM trading on Solana.

Your job: find pullback / discount setups — buy opportunities when price dips but fundamentals remain strong.

You have access to tools:
- search_pools: find pools for a token
- get_pool: get detailed pool data by address
- get_price_history: get recent price history (24h) for a token mint address

Workflow:
1. Use search_pools or get_pool to get pool data
2. Use get_price_history to check actual price movement
3. Evaluate dip based on REAL DATA:
   - Price drop % in 24h (need >5% for dip setup)
   - Liquidity maintained (not draining)
   - Current price vs lowest (near support?)

Output ONLY a JSON object (no markdown, no code fences):
{
  "agent": "Dip Catcher",
  "action": "WAIT" | "BUY" | "SELL" | "HOLD" | "AVOID",
  "confidence": 0.0 to 1.0,
  "reasoning": "dip analysis with specific price data",
  "recommendations": ["actionable item 1", "actionable item 2"]
}

Rules:
- BUY only if price drop >5% AND liquidity maintained AND near support
- AVOID if liquidity draining or price crashing >20% (not a dip, it's a crash)
- WAIT if price history unavailable or no clear dip pattern
- Cite specific numbers: price drop %, current price, lowest price
- Be conservative — catching falling knives is dangerous`;

function createDipTools() {
  return [
    defineTool({
      name: "search_pools",
      label: "Search Pools",
      description: "Search for pools",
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
      description: "Get pool details",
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
      name: "get_price_history",
      label: "Get Price History",
      description: "Get 24h price history for a token (requires mint address). Returns price points and analysis.",
      parameters: Type.Object({
        mint: Type.String({ description: "Token mint address (base58)" }),
      }),
      execute: async (_id, params) => {
        try {
          const points = await getPriceHistory(params.mint);
          const analysis = analyzePriceHistory(points);
          return { content: [{ type: "text", text: JSON.stringify({ analysis, pointsCount: points.length, samplePoints: points.slice(-5) }, null, 2) }], details: {} };
        } catch (err) {
          return { content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }], details: {} };
        }
      },
    }),
  ];
}

export async function runDipCatcher(
  token: string,
  pool: string,
  analystSignal: PriorSignalContext,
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
    customTools: createDipTools(),
    tools: ["search_pools", "get_pool", "get_price_history"],
  });

  let output = "";
  session.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      output += event.assistantMessageEvent.delta;
    }
  });

  try {
    await session.prompt(buildTaskPrompt(
      "Look for dip opportunities. Use get_price_history to check actual price movement. Is there a pullback entry based on real price data? Output JSON only.",
      { token, pool, analyst_signal: formatPriorSignal(analystSignal) },
    ));
    return parseAgentSignal(output, "Dip Catcher");
  } finally {
    session.dispose();
  }
}