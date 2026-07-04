import { config } from "../config.js";
import { fetchWithTimeout, TimeoutError } from "../lib/timeout.js";
import { ApiError } from "./api-error.js";
import type { JupiterPriceResponse, JupiterTokenResponse } from "./api-types.js";

const JUPITER = "https://api.jup.ag";

async function fetchJupiter(path: string): Promise<Response> {
  try {
    const res = await fetchWithTimeout(`${JUPITER}${path}`, config.fetchTimeoutMs);
    if (!res.ok) throw new ApiError("Jupiter", res.status);
    return res;
  } catch (err) {
    if (err instanceof ApiError || err instanceof TimeoutError) throw err;
    throw new ApiError("Jupiter", 0, err instanceof Error ? err.message : "Network error");
  }
}

export async function getTokenInfo(mint: string): Promise<JupiterTokenResponse | null> {
  try {
    const res = await fetchJupiter(`/tokens/v1/${mint}`);
    return await res.json() as JupiterTokenResponse;
  } catch {
    return null;
  }
}

export async function getTokenPrice(mint: string): Promise<number> {
  const res = await fetchJupiter(`/price?ids=${encodeURIComponent(mint)}`);
  const data = await res.json() as JupiterPriceResponse;
  return Number(data.data?.[mint]?.price || 0);
}