const PAIR_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_LEN = 64;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function validateToken(token: string): string {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > MAX_LEN) {
    throw new ValidationError(`Invalid token: must be 1-${MAX_LEN} characters`);
  }
  if (!PAIR_RE.test(trimmed)) {
    throw new ValidationError(
      `Invalid token: only letters, numbers, hyphen, and underscore allowed`,
    );
  }
  return trimmed;
}

function validatePool(pool: string): string {
  const trimmed = pool.trim();
  if (!trimmed || trimmed.length > MAX_LEN) {
    throw new ValidationError(`Invalid pool: must be 1-${MAX_LEN} characters`);
  }
  // Accept base58 Solana address OR pair label
  if (BASE58_RE.test(trimmed)) return trimmed;
  if (PAIR_RE.test(trimmed)) return trimmed;
  throw new ValidationError(
    `Invalid pool: must be pair label (e.g. SOL-USDC) or Solana base58 address`,
  );
}

export function validateInputs(
  token: string,
  pool: string,
): { token: string; pool: string } {
  return { token: validateToken(token), pool: validatePool(pool) };
}

export { validateToken, validatePool };
