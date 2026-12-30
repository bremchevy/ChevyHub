import { afterEach, describe, expect, it } from "vitest";
import {
  getProviderBaseUrl,
  getProviderStatuses,
  resolveModelId,
  findModel,
} from "../lib/catalog";
import { validateMessages } from "../lib/chat";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe("catalog", () => {
  it("reports missing providers without exposing secrets", () => {
    delete process.env.EXA_API_KEY;
    const exa = getProviderStatuses().find((item) => item.id === "exa");
    expect(exa?.configured).toBe(false);
    expect(exa?.detail).toContain("EXA_API_KEY");
    expect(JSON.stringify(exa)).not.toMatch(/sk-|Bearer /);
  });

  it("uses default base URLs and custom model IDs", () => {
    delete process.env.INFERWAY_BASE_URL;
    expect(getProviderBaseUrl("inferway")).toBe("https://api.inferway.ai/v1");
    const model = findModel("inferway-qwen4");
    expect(model).toBeTruthy();
    expect(resolveModelId(model!, { inferway: "custom/qwen" })).toBe("custom/qwen");
    expect(resolveModelId(model!, { inferway: "bad id" })).toBe(model!.modelId);
  });
});

describe("chat validation", () => {
  it("accepts a normal user message", () => {
    expect(validateMessages([{ role: "user", content: "Hello" }])).toHaveLength(1);
  });

  it("rejects empty payloads", () => {
    expect(() => validateMessages([])).toThrow(/required/);
  });
});
