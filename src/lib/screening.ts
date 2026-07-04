import type { PoolData } from "../types.js";

export interface ScreeningFilters {
  minTvl?: number;
  minVolume24h?: number;
  minFeeTvlRatio?: number;
  maxBinStep?: number;
  verified?: boolean;
}

export interface ScoredPool extends PoolData {
  score: number;
}

const DEFAULT_FILTERS: Required<ScreeningFilters> = {
  minTvl: 10_000,
  minVolume24h: 1_000,
  minFeeTvlRatio: 0.01,
  maxBinStep: 100,
  verified: false,
};

export function applyScreeningFilters(
  pools: PoolData[],
  filters: ScreeningFilters = {},
): PoolData[] {
  const f = { ...DEFAULT_FILTERS, ...filters };

  return pools.filter((pool) => {
    if (pool.liquidity < f.minTvl) return false;
    if (pool.volume24h < f.minVolume24h) return false;
    if (pool.feeTvlRatio < f.minFeeTvlRatio) return false;
    if (pool.binStep > f.maxBinStep) return false;
    if (f.verified && !pool.verified) return false;
    return true;
  });
}

export function scorePool(pool: PoolData): number {
  // Formula inspired by Meridian, adapted for available data
  const feeTvlScore = pool.feeTvlRatio * 1000;
  const volumeScore = Math.min(pool.volume24h / 100, 100); // cap at 100
  const liquidityScore = Math.log10(Math.max(pool.liquidity, 1)) * 10;

  return Math.round(feeTvlScore + volumeScore + liquidityScore);
}

export function rankPools(pools: PoolData[]): ScoredPool[] {
  return pools
    .map((pool) => ({
      ...pool,
      score: scorePool(pool),
    }))
    .sort((a, b) => b.score - a.score);
}

export function getTopPools(pools: PoolData[], limit = 3): ScoredPool[] {
  return rankPools(applyScreeningFilters(pools)).slice(0, limit);
}
