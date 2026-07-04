interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
}

export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, number[]>();

  return function checkRateLimit(key: string): boolean {
    const now = Date.now();
    const timestamps = (buckets.get(key) || []).filter(
      (t) => now - t < options.windowMs,
    );
    if (timestamps.length >= options.maxRequests) return false;
    timestamps.push(now);
    buckets.set(key, timestamps);
    return true;
  };
}