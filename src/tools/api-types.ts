export interface DexscreenerToken {
  address?: string;
  symbol?: string;
}

export interface DexscreenerLiquidity {
  usd?: number;
}

export interface DexscreenerVolume {
  h24?: number;
}

export interface DexscreenerPriceChange {
  h24?: number;
  h6?: number;
  h1?: number;
}

export interface DexscreenerTxns {
  h24?: { buys?: number; sells?: number };
}

export interface DexscreenerPair {
  chainId?: string;
  pairAddress?: string;
  dexId?: string;
  baseToken?: DexscreenerToken;
  quoteToken?: DexscreenerToken;
  priceUsd?: string | number;
  liquidity?: DexscreenerLiquidity;
  volume?: DexscreenerVolume;
  priceChange?: DexscreenerPriceChange;
  txns?: DexscreenerTxns;
  pairCreatedAt?: string;
}

export interface DexscreenerSearchResponse {
  pairs?: DexscreenerPair[];
}

export interface MeteoraToken {
  symbol?: string;
}

export interface MeteoraTimeWindowData {
  "30m"?: number;
  "1h"?: number;
  "2h"?: number;
  "4h"?: number;
  "12h"?: number;
  "24h"?: number;
}

export interface MeteoraTokenMetrics {
  address?: string;
  name?: string;
  symbol?: string;
  price?: number;
}

export interface MeteoraPoolConfig {
  bin_step?: number;
  base_fee_pct?: number;
}

export interface MeteoraPoolRecord {
  address?: string;
  name?: string;
  token_x?: MeteoraTokenMetrics;
  token_y?: MeteoraTokenMetrics;
  tokenX?: MeteoraToken;
  tokenY?: MeteoraToken;
  current_price?: number;
  price?: string | number;
  tvl?: number;
  liquidity?: string | number;
  volume?: MeteoraTimeWindowData;
  volume24h?: string | number;
  fee_tvl_ratio?: MeteoraTimeWindowData;
  feeTvlRatio?: string | number;
  pool_config?: MeteoraPoolConfig;
  binStep?: string | number;
}

export interface MeteoraPoolsListResponse {
  total?: number;
  data?: MeteoraPoolRecord[];
}

/** @deprecated Use MeteoraPoolRecord — kept for backward-compatible imports */
export type MeteoraPoolResponse = MeteoraPoolRecord;

export interface JupiterPriceEntry {
  price?: number;
}

export interface JupiterPriceResponse {
  data?: Record<string, JupiterPriceEntry>;
}

export interface JupiterTokenResponse {
  address?: string;
  symbol?: string;
  name?: string;
  decimals?: number;
  daily_volume?: number;
  created_at?: string;
  freeze_authority?: string | null;
  mint_authority?: string | null;
  permanent_delegate?: string | null;
  minted_at?: string;
  extensions?: Record<string, unknown>;
}