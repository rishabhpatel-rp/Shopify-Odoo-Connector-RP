import { describe, expect, it } from "vitest";
import { redact, redactString } from "./redact.js";

describe("redact", () => {
  it("masks secrets and PII recursively", () => {
    const out = redact({
      apiKey: "supersecret",
      authorization: "bearer abc",
      email: "john@example.com",
      phone: "555",
      name: "John",
      nested: { password: "x", keep: 1 },
      street: "1 Main St",
    }) as Record<string, unknown>;
    expect(out["apiKey"]).toBe("[REDACTED_SECRET]");
    expect(out["authorization"]).toBe("[REDACTED_SECRET]");
    expect(out["email"]).toBe("[REDACTED_PII]");
    expect(out["phone"]).toBe("[REDACTED_PII]");
    expect(out["name"]).toBe("[REDACTED_PII]");
    expect((out["nested"] as Record<string, unknown>)["password"]).toBe("[REDACTED_SECRET]");
    expect((out["nested"] as Record<string, unknown>)["keep"]).toBe(1);
    expect(out["street"]).toBe("[REDACTED_PII]");
  });
});

describe("redactString", () => {
  it("masks bearer tokens and emails in free text", () => {
    expect(redactString("auth bearer 6578616d706c65 failed for john@example.com")).toBe("auth bearer [REDACTED_SECRET] failed for [REDACTED_EMAIL]");
  });
});
