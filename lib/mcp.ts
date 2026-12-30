import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";

/**
 * Minimal MCP-over-HTTP (Streamable HTTP) JSON-RPC client.
 * Used server-side only; keys come from Vercel env vars and never
 * reach the browser. Tool allowlists are enforced by callers via
 * assertToolAllowed before any call is made.
 */

export type McpToolResult = {
  content?: Array<{ type?: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
};

export function buildMcpRequest(
  id: number,
  method: string,
  params: Record<string, unknown>,
): { jsonrpc: "2.0"; id: number; method: string; params: Record<string, unknown> } {
  return { jsonrpc: "2.0", id, method, params };
}

export function buildToolCallParams(
  name: string,
  args: Record<string, unknown>,
): { name: string; arguments: Record<string, unknown> } {
  return { name, arguments: args };
}

export function assertToolAllowed(
  tool: string,
  allowlist: ReadonlySet<string>,
): void {
  if (!allowlist.has(tool)) {
    throw Object.assign(new Error(`Tool ${tool} is not allowed in Chevy Hub`), {
      status: 403,
      code: "TOOL_BLOCKED",
    });
  }
}

/** Parse one JSON-RPC message; returns its result or null for other ids. */
export function parseMcpMessage(payload: string, requestId: number): unknown {
  const message = JSON.parse(payload) as {
    jsonrpc?: string;
    id?: unknown;
    result?: unknown;
    error?: { message?: string };
  };
  if (!message || message.jsonrpc !== "2.0") {
    throw new Error("MCP returned an invalid JSON-RPC message");
  }
  if (message.id !== requestId) return null;
  if (message.error) {
    throw new Error(
      `MCP error: ${(message.error.message ?? "unknown").slice(0, 200)}`,
    );
  }
  return message.result ?? null;
}

/** Parse a JSON or SSE (text/event-stream) MCP response body. */
export function parseMcpBody(
  body: string,
  contentType: string,
  requestId: number,
): unknown {
  if (contentType.includes("text/event-stream")) {
    for (const line of body.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      const result = parseMcpMessage(data, requestId);
      if (result !== null) return result;
    }
    throw new Error("MCP stream held no result for this request");
  }
  const result = parseMcpMessage(body, requestId);
  if (result === null) throw new Error("MCP returned the wrong request ID");
  return result;
}

/** Extract readable text (and parsed JSON when possible) from a tool result. */
export function extractToolText(result: McpToolResult): {
  text: string;
  data: unknown;
} {
  const text = (result.content ?? [])
    .filter((item) => item.type === "text" && typeof item.text === "string")
    .map((item) => item.text as string)
    .join("\n")
    .trim();
  let data: unknown = result.structuredContent ?? null;
  if (data === null && text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  return { text, data };
}

export async function callMcpTool(options: {
  endpoint: string;
  apiKey: string;
  tool: string;
  args?: Record<string, unknown>;
  allowlist: ReadonlySet<string>;
  userAgent?: string;
}): Promise<{ text: string; data: unknown }> {
  assertToolAllowed(options.tool, options.allowlist);
  let sessionId = "";
  let sequence = 0;

  async function send(
    method: string,
    params: Record<string, unknown>,
    notification = false,
  ): Promise<unknown> {
    sequence += 1;
    const id = sequence;
    const body = notification
      ? { jsonrpc: "2.0", method, params }
      : buildMcpRequest(id, method, params);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-11-25",
      Authorization: `Bearer ${options.apiKey}`,
      "User-Agent": options.userAgent ?? "chevy-hub/1.0",
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;
    const response = await fetchWithTimeout(
      options.endpoint,
      {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        redirect: "manual",
      },
      45_000,
    );
    const nextSession = response.headers.get("mcp-session-id");
    if (nextSession && /^[\x21-\x7e]+$/.test(nextSession)) {
      sessionId = nextSession;
    }
    if (response.status >= 300 && response.status < 400) {
      throw new Error("MCP endpoint redirected; refusing to follow");
    }
    if (notification) {
      if (response.status === 202 || response.ok) return null;
      throw new Error(
        sanitizeProviderError(response.status, await readErrorBody(response)),
      );
    }
    if (!response.ok) {
      throw new Error(
        sanitizeProviderError(response.status, await readErrorBody(response)),
      );
    }
    const text = await response.text();
    return parseMcpBody(
      text,
      response.headers.get("content-type") ?? "application/json",
      id,
    );
  }

  await send("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "chevy-hub", version: "1.0.0" },
  });
  await send("notifications/initialized", {}, true);
  const result = (await send(
    "tools/call",
    buildToolCallParams(options.tool, options.args ?? {}),
  )) as McpToolResult;
  const extracted = extractToolText(result ?? {});
  if (result?.isError) {
    throw new Error(
      (extracted.text || "MCP tool refused the call").slice(0, 280),
    );
  }
  return extracted;
}
