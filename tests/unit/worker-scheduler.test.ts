import { describe, expect, it } from "vitest";
import { parseIntervalMs } from "../../scripts/worker.js";

describe("worker fulfillment scheduler interval parsing (Batch 2 / Wave C2)", () => {
  it("defaults when unset/empty", () => {
    expect(parseIntervalMs(undefined, 60_000)).toBe(60_000);
    expect(parseIntervalMs("", 60_000)).toBe(60_000);
  });
  it("parses numeric ms", () => {
    expect(parseIntervalMs("15000", 60_000)).toBe(15_000);
    expect(parseIntervalMs("0", 60_000)).toBe(0);
  });
  it("off/false/disabled → 0 (disabled)", () => {
    expect(parseIntervalMs("off", 60_000)).toBe(0);
    expect(parseIntervalMs("false", 60_000)).toBe(0);
    expect(parseIntervalMs("disabled", 60_000)).toBe(0);
  });
  it("invalid → fallback", () => {
    expect(parseIntervalMs("nope", 60_000)).toBe(60_000);
    expect(parseIntervalMs("-5", 60_000)).toBe(60_000);
  });
});
