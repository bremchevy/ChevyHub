import { describe, expect, it } from "vitest";
import { sanitizeProviderError } from "../lib/http";

describe("sanitizeProviderError", () => {
  it("strips bodies that look like secrets", () => {
    expect(sanitizeProviderError(401, "invalid api_key abc")).toBe(
      "Provider returned HTTP 401",
    );
  });

  it("keeps a short safe provider message", () => {
    expect(sanitizeProviderError(404, "model not found")).toContain("model not found");
  });
});
