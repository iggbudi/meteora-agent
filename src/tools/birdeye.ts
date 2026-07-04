import { config } from "../config.js";
import { fetchWithTimeout, TimeoutError } from "../lib/timeout.js";
import { ApiError } from "./api-error.js";

const BIRDEYE = "https://public-api.birdeye.so";

async function fetchBirdeye(path: string): Promise<Response> {
  const apiKey = process.env.BIRDEYE_API_KEY || "";
  if (!apiKey) throw new ApiError("Birdeye", 0, "BIRDEYE_API_KEY not set");

  try {
    const res = await fetchWithTimeout(
      `${BIRDEYE}${path}`,
      config.fetchTimeoutMs,
      {
        headers: {
          "X-API-KEY": apiKey,
          "x-chain": "solana",
        },
      },
    );
    if (!res.ok) throw new ApiError("Birdeye", res.status);
    return res;
  } catch (err) {
    if (err instanceof ApiError || err instanceof TimeoutError) throw err;
    throw new ApiError("Birdeye", 0, err instanceof Error ? err.message : "Network error");
  }
}

export interface PricePoint {
  timestamp: number;
  price: number;
}

/**
 * Fetch OHLCV price history from Birdeye.
 * Returns price points for the last N hours (default 24h).
 * Falls back to empty array if API key not set or request fails.
 */
export async function getPriceHistory(
  mint: string,
  hours = 24,
): Promise<PricePoint[]> {
  try {
    const now = Math.floor(Date.now() / 1000);
    const start = now - hours * 3600;
    const res = await fetchBirdeye(
      `/defi/ohlcv?address=${encodeURIComponent(mint)}&type=1H&time_from=${start}&time_to=${now}`,
    );
    const data = await res.json() as { data?: { items?: Array<{ unixTime: number; o: number; h: number; l: number; c: number }> } };
    return (data.data?.items || []).map((item) => ({
      timestamp: item.unixTime,
      price: item.c, // close price
    }));
  } catch {
    return [];
  }
}

/**
 * Analyze price history for dip detection.
 * Returns summary: priceDrop24h, volumeSpike, lowestPrice, currentPrice.
 */
export function analyzePriceHistory(points: PricePoint[]): {
  priceDrop24h: number;
  lowestPrice: number;
  currentPrice: number;
  hasData: boolean;
} {
  if (points.length < 2) {
    return { priceDrop24h: 0, lowestPrice: 0, currentPrice: 0, hasData: false };
  }

  const first = points[0].price;
  const last = points[points.length - 1].price;
  const lowest = Math.min(...points.map((p) => p.price));
  const drop = first > 0 ? ((first - last) / first) * 100 : 0;

  return {
    priceDrop24h: Math.round(drop * 100) / 100,
    lowestPrice: lowest,
    currentPrice: last,
    hasData: true,
  };
}
