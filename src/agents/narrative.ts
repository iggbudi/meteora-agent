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
import { searchPools } from "../tools/dexscreener.js";
import { getTokenInfo, getTokenPrice } from "../tools/jupiter.js";
import type { AgentResult } from "../types.js";

const SYSTEM_PROMPT = `You are a Narrative Desk Agent for Meteora DLMM trading on Solana.

Your job: evaluate token narrative, community sentiment, and market context.

You have access to tools:
- search_pools: find pools for a token (use to discover the token mint address from pool data)
- get_token_info: get token metadata from Jupiter (name, symbol, decimals, volume, creation date)
- get_token_price: get current token price in USD

Workflow:
1. Use search_pools to find pools and extract the base token mint address
2. Use get_token_info with the mint address to get token metadata
3. Use get_token_price to get current price
4. Assess narrative based on REAL DATA:
   - Daily volume (high = active trading, low = dead project)
   - Creation date (newer = higher risk, older = more established)
   - Freeze/mint authority (null = more decentralized = better)
   - Token name and symbol recognition

Output ONLY a JSON object (no markdown, no code fences):
{
  "agent": "Narrative Desk",
  "action": "WAIT" | "BUY" | "SELL" | "HOLD" | "AVOID",
  "confidence": 0.0 to 1.0,
  "reasoning": "narrative assessment with real data citations",
  "recommendations": ["actionable item 1", "actionable item 2"]
}

Rules:
- AVOID if token has no data, dead project, or freeze_authority exists (centralization risk)
- WAIT if data insufficient or narrative unclear
- BUY only if strong narrative + active trading + established token
- Cite specific numbers from tools in your reasoning (volume, price, age)
- Be skeptical of hype without substance`;

function createNarrativeTools() {
  return [
    defineTool({
      name: "search_pools",
      label: "Search Pools",
      description: "Search for Meteora DLMM pools by token symbol to find mint address",
      parameters: Type.Object({
        query: Type.String({ description: "Token symbol or pair" }),
      }),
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
      name: "get_token_info",
      label: "Get Token Info",
      description: "Get token metadata from Jupiter (name, symbol, volume, creation date, authorities)",
      parameters: Type.Object({
        mint: Type.String({ description: "Token mint address (base58)" }),
      }),
      execute: async (_id, params) => {
        try {
          const info = await getTokenInfo(params.mint);
          if (!info) return { content: [{ type: "text", text: JSON.stringify({ error: "Token not found" }) }], details: {} };
          const price = await getTokenPrice(params.mint).catch(() => 0);
          return { content: [{ type: "text", text: JSON.stringify({ ...info, price }, null, 2) }], details: {} };
        } catch (err) {
          return { content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }], details: {} };
        }
      },
    }),
    defineTool({
      name: "get_token_price",
      label: "Get Token Price",
      description: "Get current token price in USD",
      parameters: Type.Object({
        mint: Type.String({ description: "Token mint address (base58)" }),
      }),
      execute: async (_id, params) => {
        try {
          const price = await getTokenPrice(params.mint);
          return { content: [{ type: "text", text: JSON.stringify({ price }) }], details: {} };
        } catch (err) {
          return { content: [{ type: "text", text: JSON.stringify({ error: formatApiError(err) }) }], details: {} };
        }
      },
    }),
  ];
}

export async function runNarrative(token: string, pool: string): Promise<AgentResult> {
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
    customTools: createNarrativeTools(),
    tools: ["search_pools", "get_token_info", "get_token_price"],
  });

  let output = "";
  session.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      output += event.assistantMessageEvent.delta;
    }
  });

  try {
    await session.prompt(buildTaskPrompt(
      "Evaluate token narrative using real data. Search for pools to find the mint address, then get token info and price. Cite specific numbers in your reasoning. Output JSON only.",
      { token, pool },
    ));
    return parseAgentSignal(output, "Narrative Desk");
  } finally {
    session.dispose();
  }
}