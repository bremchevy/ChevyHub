import { envValue, providerConfigured } from "./catalog";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";

export type InboundLog = {
  id: string;
  source: "agentphone" | "retell";
  kind: "call" | "sms";
  from: string;
  to?: string;
  at?: string;
  preview?: string;
  status?: string;
};

async function agentPhoneLogs(): Promise<InboundLog[]> {
  const key = envValue("AGENTPHONE_API_KEY");
  const headers = { Authorization: `Bearer ${key}` };
  const callsRes = await fetchWithTimeout(
    "https://api.agentphone.ai/v1/calls?direction=inbound&limit=8",
    { headers },
    15_000,
  );
  if (!callsRes.ok) {
    throw new Error(
      sanitizeProviderError(callsRes.status, await readErrorBody(callsRes)),
    );
  }
  const callsJson = (await callsRes.json()) as {
    data?: Array<{
      id?: string;
      fromNumber?: string;
      toNumber?: string;
      startedAt?: string;
      lastTranscriptSnippet?: string;
      status?: string;
    }>;
  };
  const logs: InboundLog[] = (callsJson.data ?? []).map((call) => ({
    id: call.id || crypto.randomUUID(),
    source: "agentphone",
    kind: "call",
    from: call.fromNumber || "Unknown",
    to: call.toNumber,
    at: call.startedAt,
    preview: call.lastTranscriptSnippet,
    status: call.status,
  }));

  const numbersRes = await fetchWithTimeout(
    "https://api.agentphone.ai/v1/numbers?limit=5",
    { headers },
    15_000,
  );
  if (numbersRes.ok) {
    const numbersJson = (await numbersRes.json()) as {
      data?: Array<{ id?: string }>;
    };
    const first = numbersJson.data?.[0]?.id;
    if (first) {
      const smsRes = await fetchWithTimeout(
        `https://api.agentphone.ai/v1/numbers/${first}/messages?limit=8`,
        { headers },
        15_000,
      );
      if (smsRes.ok) {
        const smsJson = (await smsRes.json()) as {
          data?: Array<{
            id?: string;
            from_?: string;
            to?: string;
            body?: string;
            receivedAt?: string;
            direction?: string;
          }>;
        };
        for (const message of smsJson.data ?? []) {
          if (message.direction && message.direction !== "inbound") continue;
          logs.push({
            id: message.id || crypto.randomUUID(),
            source: "agentphone",
            kind: "sms",
            from: message.from_ || "Unknown",
            to: message.to,
            at: message.receivedAt,
            preview: message.body,
          });
        }
      }
    }
  }
  return logs;
}

async function retellLogs(): Promise<InboundLog[]> {
  const key = envValue("RETELL_API_KEY");
  const response = await fetchWithTimeout(
    "https://api.retellai.com/v3/list-calls",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        limit: 8,
        sort_order: "descending",
        filter_criteria: {
          direction: { type: "enum", op: "in", value: ["inbound"] },
        },
      }),
    },
    15_000,
  );
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
  const payload = (await response.json()) as {
    items?: Array<{
      call_id?: string;
      from_number?: string;
      to_number?: string;
      start_timestamp?: number;
      call_status?: string;
    }>;
  };
  return (payload.items ?? []).map((call) => ({
    id: call.call_id || crypto.randomUUID(),
    source: "retell" as const,
    kind: "call" as const,
    from: call.from_number || "Unknown",
    to: call.to_number,
    at: call.start_timestamp
      ? new Date(call.start_timestamp).toISOString()
      : undefined,
    status: call.call_status,
  }));
}

export async function loadInboundLogs(): Promise<{
  logs: InboundLog[];
  errors: string[];
  missing: string[];
}> {
  const logs: InboundLog[] = [];
  const errors: string[] = [];
  const missing: string[] = [];

  if (!providerConfigured("agentphone")) missing.push("AGENTPHONE_API_KEY");
  else {
    try {
      logs.push(...(await agentPhoneLogs()));
    } catch (error) {
      errors.push(
        `AgentPhone: ${error instanceof Error ? error.message : "failed"}`,
      );
    }
  }

  if (!providerConfigured("retell")) missing.push("RETELL_API_KEY");
  else {
    try {
      logs.push(...(await retellLogs()));
    } catch (error) {
      errors.push(`Retell: ${error instanceof Error ? error.message : "failed"}`);
    }
  }

  logs.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  return { logs, errors, missing };
}
