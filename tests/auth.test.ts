import { describe, expect, it } from "vitest";
import {
  pinsMatch,
  signSession,
  verifySession,
} from "../lib/auth";

describe("PIN session", () => {
  it("signs and verifies a session cookie", () => {
    const token = signSession("2468", 1_700_000_000_000);
    expect(verifySession(token, "2468", 1_700_000_000_000)).toBe(true);
    expect(verifySession(token, "1357", 1_700_000_000_000)).toBe(false);
  });

  it("rejects expired or tampered cookies", () => {
    const token = signSession("2468", 1_700_000_000_000);
    expect(verifySession(token, "2468", 1_700_000_000_000 + 15 * 24 * 60 * 60 * 1000)).toBe(
      false,
    );
    expect(verifySession(`${token}00`, "2468", 1_700_000_000_000)).toBe(false);
  });

  it("compares PINs without leaking length via early return mismatch", () => {
    expect(pinsMatch("1234", "1234")).toBe(true);
    expect(pinsMatch("1234", "0000")).toBe(false);
    expect(pinsMatch("1234", "12345")).toBe(false);
  });
});
