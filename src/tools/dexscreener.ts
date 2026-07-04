import { config } from "../config.js";
import { fetchWithTimeout, TimeoutError } from "../lib/timeout.js";
import { ApiError } from "./api-error.js";
import { applyScreeningFilters, rankPools } from "../lib/screening.js";
import type {
  DexscreenerPair,
  DexscreenerSearchResponse,
  MeteoraPoolRecord,
  MeteoraPoolsListResponse,
} from "./api-types.js";
import type { PoolData, ScoredPool } from "../types.js";

const DEXSCREENER = "https://api.dexscreener.com/latest/dex";
const DEXSCREENER_TOKEN_PAIRS = "https://api.dexscreener.com/token-pairs/v1";
const METEORA_DLMM = "https://dlmm.datapi.meteora.ag";
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const METEORA_DEX_IDS = new Set(["meteora", "meteora_dlmm"]);
const COMMON_SOLANA_TOKEN_MINTS: Record<string, string> = {
  SOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkYKnH5mWJw6rP4b",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3nGp8XbqA5hPs5hYyCyM1pPB263",
};

async function fetchApi(url: string, service: string): Promise<Response> {
  try {
    const res = await fetchWithTimeout(url, config.fetchTimeoutMs);
    if (!res.ok) throw new ApiError(service, res.status);
    return res;
  } catch (err) {
    if (err instanceof ApiError || err instanceof TimeoutError) throw err;
    throw new ApiError(service, 0, err instanceof Error ? err.message : "Network error");
  }
}

async function searchMeteoraPools(query: string, limit = 10): Promise<PoolData[]> {
  const res = await fetchApi(
    `${METEORA_DLMM}/pools?query=${encodeURIComponent(query)}&sort_by=volume_24h:desc&page_size=${limit}`,
    "Meteora DLMM",
  );
  const data = await res.json() as MeteoraPoolsListResponse;
  return (data.data || []).map((p) => mapMeteoraPool(p, String(p.address || "")));
}

async function searchDexscreenerPools(query: string): Promise<PoolData[]> {
  const res = await fetchApi(
    `${DEXSCREENER}/search?q=${encodeURIComponent(query)}`,
    "Dexscreener",
  );
  const data = await res.json() as DexscreenerSearchResponse;
  return (data.pairs || [])
    .filter((p) => p.chainId === "solana" && METEORA_DEX_IDS.has(p.dexId || ""))
    .slice(0, 10)
    .map(mapDexscreenerPair);
}

async function searchDexscreenerTokenPairs(query: string): Promise<PoolData[]> {
  const mint = SOLANA_ADDRESS_RE.test(query)
    ? query
    : COMMON_SOLANA_TOKEN_MINTS[query.trim().toUpperCase()];

  if (!mint) return [];

  const res = await fetchApi(
    `${DEXSCREENER_TOKEN_PAIRS}/solana/${encodeURIComponent(mint)}`,
    "Dexscreener",
  );
  const data = await res.json() as DexscreenerPair[];
  return (Array.isArray(data) ? data : [])
    .filter((p) => p.chainId === "solana" && METEORA_DEX_IDS.has(p.dexId || ""))
    .slice(0, 10)
    .map(mapDexscreenerPair);
}

export async function searchPools(query: string): Promise<PoolData[]> {
  const [meteoraResult, dexResult, dexTokenPairsResult] = await Promise.allSettled([
    searchMeteoraPools(query),
    searchDexscreenerPools(query),
    searchDexscreenerTokenPairs(query),
  ]);

  const merged: PoolData[] = [];
  const seen = new Set<string>();

  for (const source of [
    meteoraResult.status === "fulfilled" ? meteoraResult.value : [],
    dexResult.status === "fulfilled" ? dexResult.value : [],
    dexTokenPairsResult.status === "fulfilled" ? dexTokenPairsResult.value : [],
  ]) {
    for (const pool of source) {
      if (!pool.address || seen.has(pool.address)) continue;
      seen.add(pool.address);
      merged.push(pool);
    }
  }

  return merged.slice(0, 10);
}

export async function getPoolByAddress(address: string): Promise<PoolData> {
  const res = await fetchApi(`${METEORA_DLMM}/pools/${address}`, "Meteora DLMM");
  const data = await res.json() as MeteoraPoolRecord;
  return mapMeteoraPool(data, address);
}

export async function discoverPools(limit = 20): Promise<PoolData[]> {
  const pageSize = Math.min(Math.max(limit, 1), 1000);
  const res = await fetchApi(
    `${METEORA_DLMM}/pools?sort_by=volume_24h:desc&page_size=${pageSize}`,
    "Meteora DLMM",
  );
  const data = await res.json() as MeteoraPoolsListResponse;
  return (data.data || []).map((p) => mapMeteoraPool(p, String(p.address || "")));
}

export async function discoverPoolsByToken(token: string, limit = 3): Promise<ScoredPool[]> {
  const pools = await searchPools(token);
  const filtered = applyScreeningFilters(pools);
  // Dexscreener fallback pools do not expose DLMM fee/bin metrics, so avoid
  // returning "not found" when Meteora's pool API is unavailable.
  const ranked = rankPools(filtered.length > 0 ? filtered : pools);
  return ranked.slice(0, limit);
}

export async function resolvePoolData(
  token: string,
  pool: string,
): Promise<PoolData | undefined> {
  try {
    if (SOLANA_ADDRESS_RE.test(pool)) {
      return await getPoolByAddress(pool);
    }

    const queries = pool.includes("-") || pool.includes("/")
      ? [pool.replace("/", "-")]
      : [pool, `${token}-${pool}`, `${token}-USDC`, token];

    for (const query of [...new Set(queries)]) {
      const pools = await searchPools(query);
      const match = pools.find((p) =>
        p.baseToken.toLowerCase() === token.toLowerCase()
        || p.pairLabel.toLowerCase().includes(token.toLowerCase()),
      ) || pools[0];

      if (!match?.address) continue;

      try {
        return await getPoolByAddress(match.address);
      } catch {
        return match;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function mapDexscreenerPair(p: DexscreenerPair): PoolData {
  return {
    address: String(p.pairAddress || ""),
    pairLabel: `${p.baseToken?.symbol || "?"}/${p.quoteToken?.symbol || "?"}`,
    baseToken: p.baseToken?.symbol || "",
    quoteToken: p.quoteToken?.symbol || "",
    baseTokenMint: p.baseToken?.address || undefined,
    quoteTokenMint: p.quoteToken?.address || undefined,
    price: Number(p.priceUsd || 0),
    priceChange24h: Number(p.priceChange?.h24 ?? 0),
    liquidity: Number(p.liquidity?.usd || 0),
    volume24h: Number(p.volume?.h24 || 0),
    feeTvlRatio: 0,
    binStep: 0,
    verified: false,
  };
}

function mapMeteoraPool(data: MeteoraPoolRecord, fallbackAddress: string): PoolData {
  const tokenX = data.token_x ?? { symbol: data.tokenX?.symbol };
  const tokenY = data.token_y ?? { symbol: data.tokenY?.symbol };

  return {
    address: String(data.address || fallbackAddress),
    pairLabel: String(data.name || `${tokenX.symbol || "?"}/${tokenY.symbol || "?"}`),
    baseToken: tokenX.symbol || "",
    quoteToken: tokenY.symbol || "",
    baseTokenMint: data.token_x?.address || undefined,
    quoteTokenMint: data.token_y?.address || undefined,
    price: Number(data.current_price ?? data.price ?? 0),
    liquidity: Number(data.tvl ?? data.liquidity ?? 0),
    volume24h: Number(data.volume?.["24h"] ?? data.volume24h ?? 0),
    feeTvlRatio: Number(data.fee_tvl_ratio?.["24h"] ?? data.feeTvlRatio ?? 0),
    binStep: Number(data.pool_config?.bin_step ?? data.binStep ?? 0),
    verified: true,
  };
}