import { extractJsonObject, parseAgentSignal } from "./parse-signal.js";
import type { TestCheck } from "./aggregate.test.js";

export function runParseSignalTests(): TestCheck[] {
  const nested = 'noise {"agent":"Scout","action":"BUY","confidence":0.8,"reasoning":"ok","meta":{"a":1}} tail';
  const parsed = parseAgentSignal(nested, "Scout");
  const invalid = parseAgentSignal("not json at all", "Analyst");
  const badAction = parseAgentSignal('{"action":"YOLO","confidence":2}', "Scout");
  const extracted = extractJsonObject(nested);

  return [
    ["parses nested JSON", parsed.signal.action === "BUY" && parsed.signal.confidence === 0.8],
    ["extractJsonObject returns action", extracted?.action === "BUY"],
    ["fallback on missing JSON", invalid.signal.action === "WAIT" && invalid.signal.confidence === 0.1],
    ["invalid action becomes WAIT", badAction.signal.action === "WAIT"],
    ["confidence clamped to 1", badAction.signal.confidence === 1],
    ["preserves agent name", parsed.signal.agent === "Scout"],
  ];
}