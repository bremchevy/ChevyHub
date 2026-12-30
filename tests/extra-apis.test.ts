import { afterEach, describe, expect, it } from "vitest";
import { requirePinForAction } from "../lib/auth";
import {
  assertToolAllowed,
  buildMcpRequest,
  buildToolCallParams,
  extractToolText,
  parseMcpBody,
} from "../lib/mcp";
import {
  AIRC20_READ_TOOLS,
  IDLE_ACRES_READ_TOOLS,
  MOBILERUN_READ_TOOLS,
} from "../lib/mcp-providers";
import {
  extractReadableText,
  isPrivateIp,
  validateFetchUrl,
} from "../lib/webfetch";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe("web fetch SSRF guard", () => {
  it("blocks private, loopback, link-local and metadata IPs", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.5",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "::1",
      "fe80::1",
      "fd00::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    expect(isPrivateIp("8.8.8.8")).toBe(false);
    expect(isPrivateIp("1.1.1.1")).toBe(false);
  });

  it("rejects non-http, credentialed, local and private URLs", () => {
    expect(() => validateFetchUrl("file:///etc/passwd")).toThrow();
    expect(() => validateFetchUrl("https://user:pass@example.com")).toThrow();
    expect(() => validateFetchUrl("http://localhost:3000")).toThrow();
    expect(() => validateFetchUrl("http://foo.local")).toThrow();
    expect(() => validateFetchUrl("http://169.254.169.254/latest")).toThrow();
    expect(() => validateFetchUrl("not a url")).toThrow();
    expect(validateFetchUrl("https://example.com/a").hostname).toBe(
      "example.com",
    );
  });

  it("extracts title and readable text", () => {
    const { title, text } = extractReadableText(
      "<html><head><title>Hi &amp; bye</title><style>x{}</style></head>" +
        "<body><script>evil()</script><p>First</p><p>Second</p></body></html>",
    );
    expect(title).toBe("Hi & bye");
    expect(text).toContain("First");
    expect(text).toContain("Second");
    expect(text).not.toContain("evil");
  });
});

describe("MCP client shaping", () => {
  it("builds JSON-RPC and tool-call payloads", () => {
    expect(buildMcpRequest(3, "tools/call", { name: "observe" })).toEqual({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "observe" },
    });
    expect(buildToolCallParams("observe", {})).toEqual({
      name: "observe",
      arguments: {},
    });
  });

  it("parses JSON and SSE bodies and rejects wrong ids", () => {
    const json = JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      result: { ok: true },
    });
    expect(parseMcpBody(json, "application/json", 2)).toEqual({ ok: true });
    expect(() => parseMcpBody(json, "application/json", 9)).toThrow();
    const sse = `event: message\ndata: ${json}\n\n`;
    expect(parseMcpBody(sse, "text/event-stream", 2)).toEqual({ ok: true });
  });

  it("extracts tool text and parsed JSON data", () => {
    const extracted = extractToolText({
      content: [{ type: "text", text: '{"coins": 42}' }],
    });
    expect(extracted.data).toEqual({ coins: 42 });
  });

  it("allowlists block acting, controlling and minting tools", () => {
    expect(() => assertToolAllowed("airc_status", AIRC20_READ_TOOLS)).not.toThrow();
    expect(() => assertToolAllowed("airc_mint_start", AIRC20_READ_TOOLS)).toThrow(
      /not allowed/,
    );
    expect(() => assertToolAllowed("observe", IDLE_ACRES_READ_TOOLS)).not.toThrow();
    expect(() => assertToolAllowed("act", IDLE_ACRES_READ_TOOLS)).toThrow();
    expect(() => assertToolAllowed("plan", IDLE_ACRES_READ_TOOLS)).toThrow();
    expect(() =>
      assertToolAllowed("list_devices", MOBILERUN_READ_TOOLS),
    ).not.toThrow();
    expect(() => assertToolAllowed("run_task", MOBILERUN_READ_TOOLS)).toThrow();
    expect(() =>
      assertToolAllowed("device_action_tap", MOBILERUN_READ_TOOLS),
    ).toThrow();
  });
});

describe("fail-closed PIN for acting routes", () => {
  it("returns 503 when APP_PIN is not set", async () => {
    delete process.env.APP_PIN;
    const response = requirePinForAction(
      new Request("https://chevy-hub.vercel.app/api/devin", {
        method: "POST",
      }),
    );
    expect(response?.status).toBe(503);
    const body = (await response?.json()) as { code?: string };
    expect(body.code).toBe("PIN_NOT_CONFIGURED");
  });

  it("returns 401 when PIN is set but session is missing", () => {
    process.env.APP_PIN = "2468";
    const response = requirePinForAction(
      new Request("https://chevy-hub.vercel.app/api/webfetch", {
        method: "POST",
      }),
    );
    expect(response?.status).toBe(401);
  });
});
