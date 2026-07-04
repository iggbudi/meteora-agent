import { applyScreeningFilters, scorePool, rankPools, getTopPools } from "./screening.js";
import type { PoolData } from "../types.js";
import type { TestCheck } from "./aggregate.test.js";

const mockPools: PoolData[] = [
  {
    address: "pool1",
    pairLabel: "SOL-USDC",
    baseToken: "SOL",
    quoteToken: "USDC",
    price: 150,
    liquidity: 500_000,
    volume24h: 50_000,
    feeTvlRatio: 0.05,
    binStep: 5,
    verified: true,
  },
  {
    address: "pool2",
    pairLabel: "BONK-USDC",
    baseToken: "BONK",
    quoteToken: "USDC",
    price: 0.00001,
    liquidity: 5_000,
    volume24h: 500,
    feeTvlRatio: 0.02,
    binStep: 50,
    verified: false,
  },
  {
    address: "pool3",
    pairLabel: "JUP-USDC",
    baseToken: "JUP",
    quoteToken: "USDC",
    price: 0.8,
    liquidity: 100_000,
    volume24h: 20_000,
    feeTvlRatio: 0.03,
    binStep: 10,
    verified: true,
  },
];

export function runScreeningTests(): TestCheck[] {
  const checks: TestCheck[] = [];

  // applyScreeningFilters tests
  const filteredByTvl = applyScreeningFilters(mockPools, { minTvl: 50_000 });
  checks.push(["filters by minTvl", filteredByTvl.length === 2 && filteredByTvl.map(p => p.address).join(",") === "pool1,pool3"]);

  const filteredByVolume = applyScreeningFilters(mockPools, { minVolume24h: 10_000 });
  checks.push(["filters by minVolume24h", filteredByVolume.length === 2]);

  const filteredByFeeTvl = applyScreeningFilters(mockPools, { minFeeTvlRatio: 0.04 });
  checks.push(["filters by minFeeTvlRatio", filteredByFeeTvl.length === 1 && filteredByFeeTvl[0].address === "pool1"]);

  const filteredByBinStep = applyScreeningFilters(mockPools, { maxBinStep: 20 });
  checks.push(["filters by maxBinStep", filteredByBinStep.length === 2 && filteredByBinStep.map(p => p.address).join(",") === "pool1,pool3"]);

  const filteredByVerified = applyScreeningFilters(mockPools, { verified: true });
  checks.push(["filters by verified", filteredByVerified.length === 2 && filteredByVerified.every(p => p.verified)]);

  const filteredCombined = applyScreeningFilters(mockPools, {
    minTvl: 50_000,
    minVolume24h: 10_000,
    verified: true,
  });
  checks.push(["combines multiple filters", filteredCombined.length === 2]);

  const filteredEmpty = applyScreeningFilters(mockPools, { minTvl: 1_000_000 });
  checks.push(["returns empty array when no pools pass", filteredEmpty.length === 0]);

  const filteredDefault = applyScreeningFilters(mockPools);
  checks.push(["uses default filters when none provided", filteredDefault.length > 0]);

  // scorePool tests
  const score = scorePool(mockPools[0]);
  checks.push(["scores pool based on fee/TVL, volume, liquidity", score > 0 && typeof score === "number"]);

  const highFeePool = { ...mockPools[0], feeTvlRatio: 0.1 };
  const lowFeePool = { ...mockPools[0], feeTvlRatio: 0.01 };
  checks.push(["higher fee/TVL ratio increases score", scorePool(highFeePool) > scorePool(lowFeePool)]);

  const highVolPool = { ...mockPools[0], volume24h: 100_000 };
  const lowVolPool = { ...mockPools[0], volume24h: 1_000 };
  checks.push(["higher volume increases score", scorePool(highVolPool) > scorePool(lowVolPool)]);

  const highLiqPool = { ...mockPools[0], liquidity: 1_000_000 };
  const lowLiqPool = { ...mockPools[0], liquidity: 10_000 };
  checks.push(["higher liquidity increases score", scorePool(highLiqPool) > scorePool(lowLiqPool)]);

  // rankPools tests
  const ranked = rankPools(mockPools);
  checks.push(["returns pools sorted by score descending", ranked.length === 3 && ranked[0].score >= ranked[1].score && ranked[1].score >= ranked[2].score]);
  checks.push(["includes score in returned pools", ranked.every(pool => pool.score !== undefined && typeof pool.score === "number")]);

  // getTopPools tests
  const top2 = getTopPools(mockPools, 2);
  checks.push(["returns top N pools after filtering and ranking", top2.length === 2 && top2[0].score >= top2[1].score]);

  const topDefault = getTopPools(mockPools);
  checks.push(["defaults to top 3", topDefault.length <= 3]);

  return checks;
}
