import { validateInputs, ValidationError } from "./validate.js";
import type { TestCheck } from "./aggregate.test.js";

export function runValidateTests(): TestCheck[] {
  const good = validateInputs("SOL", "SOL-USDC");

  let rejectsScript = false;
  try {
    validateInputs("<script>", "SOL-USDC");
  } catch (err) {
    rejectsScript = err instanceof ValidationError;
  }

  let rejectsSemicolon = false;
  try {
    validateInputs("SOL", "ignore;DROP");
  } catch (err) {
    rejectsSemicolon = err instanceof ValidationError;
  }

  let rejectsEmpty = false;
  try {
    validateInputs("", "SOL-USDC");
  } catch (err) {
    rejectsEmpty = err instanceof ValidationError;
  }

  // Test base58 Solana address validation
  const base58Address = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
  let acceptsBase58 = false;
  try {
    const result = validateInputs("SOL", base58Address);
    acceptsBase58 = result.pool === base58Address;
  } catch {
    acceptsBase58 = false;
  }

  // Test invalid base58 (contains invalid characters)
  let rejectsInvalidBase58 = false;
  try {
    validateInputs("SOL", "!@#$%"); // Contains special characters invalid in both base58 and pair labels
  } catch (err) {
    rejectsInvalidBase58 = err instanceof ValidationError;
  }

  return [
    ["accepts valid token", good.token === "SOL"],
    ["accepts valid pool", good.pool === "SOL-USDC"],
    ["rejects script injection", rejectsScript],
    ["rejects semicolon in pool", rejectsSemicolon],
    ["rejects empty token", rejectsEmpty],
    ["trims whitespace", validateInputs("  SOL  ", " SOL-USDC ").token === "SOL"],
    ["accepts base58 Solana address", acceptsBase58],
    ["rejects invalid base58 characters", rejectsInvalidBase58],
  ];
}