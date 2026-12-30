import { getProviderStatuses, providerConfigured } from "./catalog";
import { pingExa } from "./exa";
import { pingGemini } from "./gemini";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";
import { pingOpenAi } from "./openai";
import { pingDevin } from "./devin";
import { pingDial } from "./dial";
import { pingAirc20, pingIdleAcres, pingMobilerun } from "./mcp-providers";
import type { ProviderStatus } from "./types";
import { envValue } from "./catalog";

async function pingAgentPhone(): Promise<void> {
  const key = envValue("AGENTPHONE_API_KEY");
  const response = await fetchWithTimeout(
    "https://api.agentphone.ai/v1/calls?limit=1",
    { headers: { Authorization: `Bearer ${key}` } },
    15_000,
  );
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
}

async function pingRetell(): Promise<void> {
  const key = envValue("RETELL_API_KEY");
  const response = await fetchWithTimeout(
    "https://api.retellai.com/v3/list-calls",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ limit: 1 }),
    },
    15_000,
  );
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
}

export async function pingProviders(): Promise<ProviderStatus[]> {
  const statuses = getProviderStatuses();
  await Promise.all(
    statuses.map(async (status) => {
      if (!status.configured) {
        status.live = "skipped";
        status.liveMessage = status.detail;
        return;
      }
      const started = Date.now();
      try {
        if (status.id === "gemini") await pingGemini();
        else if (status.id === "exa") await pingExa();
        else if (status.id === "agentphone") await pingAgentPhone();
        else if (status.id === "retell") await pingRetell();
        else if (status.id === "devin") await pingDevin();
        else if (status.id === "mobilerun") await pingMobilerun();
        else if (status.id === "idleacres") await pingIdleAcres();
        else if (status.id === "airc20") await pingAirc20();
        else if (status.id === "dial") await pingDial();
        else if (status.id === "webfetch") {
          // No key and no upstream to ping; route is SSRF-guarded.
        }
        else if (
          status.id === "adaption" ||
          status.id === "inferway" ||
          status.id === "omniai" ||
          status.id === "hcnsec"
        ) {
          await pingOpenAi(status.id);
        }
        status.live = "ok";
        status.liveMessage = "Responded";
        status.latencyMs = Date.now() - started;
      } catch (error) {
        status.live = "error";
        status.liveMessage =
          error instanceof Error ? error.message : "Ping failed";
        status.latencyMs = Date.now() - started;
      }
    }),
  );
  return statuses;
}

export function configuredSnapshot() {
  return {
    pinRequired: Boolean(envValue("APP_PIN")),
    providers: getProviderStatuses(),
    anyChatConfigured:
      providerConfigured("adaption") ||
      providerConfigured("inferway") ||
      providerConfigured("omniai") ||
      providerConfigured("gemini") ||
      providerConfigured("hcnsec"),
  };
}
