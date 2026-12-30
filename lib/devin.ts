import { envValue } from "./catalog";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";

const DEFAULT_ORG_ID = "org-e1dbcd8f4b56430980948f481e4720d2"; // M EE
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function orgId(): string {
  return envValue("DEVIN_ORG_ID") || DEFAULT_ORG_ID;
}

async function devinFetch(
  path: string,
  init: { method?: string; body?: Record<string, unknown> } = {},
): Promise<unknown> {
  const key = envValue("DEVIN_API_KEY");
  if (!key) {
    throw Object.assign(new Error("Add DEVIN_API_KEY in Vercel"), {
      status: 400,
      code: "MISSING_ENV",
      missing: ["DEVIN_API_KEY"],
    });
  }
  const response = await fetchWithTimeout(
    `https://api.devin.ai${path}`,
    {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      redirect: "manual",
    },
    30_000,
  );
  if (response.status >= 300 && response.status < 400) {
    throw new Error("Devin endpoint redirected; refusing to follow");
  }
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
  return response.json().catch(() => ({}));
}

export async function pingDevin(): Promise<void> {
  await devinFetch("/v3/self");
}

export async function listDevinSessions(limit = 10): Promise<unknown> {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit) || 10));
  return devinFetch(
    `/v3/organizations/${encodeURIComponent(orgId())}/sessions?limit=${safeLimit}`,
  );
}

export async function createDevinSession(options: {
  prompt: string;
  title?: string;
}): Promise<unknown> {
  const prompt = options.prompt.trim().slice(0, 8000);
  if (!prompt) {
    throw Object.assign(new Error("prompt is required"), { status: 400 });
  }
  return devinFetch(`/v3/organizations/${encodeURIComponent(orgId())}/sessions`, {
    method: "POST",
    body: {
      prompt,
      ...(options.title?.trim()
        ? { title: options.title.trim().slice(0, 200) }
        : {}),
    },
  });
}

export async function sendDevinMessage(options: {
  sessionId: string;
  message: string;
}): Promise<unknown> {
  if (!SESSION_ID_PATTERN.test(options.sessionId)) {
    throw Object.assign(new Error("Invalid session ID"), { status: 400 });
  }
  const message = options.message.trim().slice(0, 8000);
  if (!message) {
    throw Object.assign(new Error("message is required"), { status: 400 });
  }
  return devinFetch(
    `/v3/organizations/${encodeURIComponent(orgId())}/sessions/${encodeURIComponent(options.sessionId)}/messages`,
    { method: "POST", body: { message } },
  );
}
