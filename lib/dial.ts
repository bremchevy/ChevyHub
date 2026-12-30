import { envValue } from "./catalog";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";

/**
 * Dial (Aloha Labs) REST client. Read-only status here: account,
 * numbers, usage, messages. Provisioning is deliberately not exposed.
 * Note: the saved key's first provisioning call was unauthorized and
 * no number exists yet, so a configured key may still fail live.
 * Auth placement was not recorded in the connector doc; Bearer is
 * the documented-style default for this API host.
 */

const BASE = "https://aloha-dial-api.onrender.com";

async function dialFetch(path: string): Promise<unknown> {
  const key = envValue("DIAL_API_KEY");
  if (!key) {
    throw Object.assign(new Error("Add DIAL_API_KEY in Vercel"), {
      status: 400,
      code: "MISSING_ENV",
      missing: ["DIAL_API_KEY"],
    });
  }
  const response = await fetchWithTimeout(
    `${BASE}${path}`,
    {
      headers: { Authorization: `Bearer ${key}` },
      redirect: "manual",
    },
    30_000,
  );
  if (response.status >= 300 && response.status < 400) {
    throw new Error("Dial endpoint redirected; refusing to follow");
  }
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
  return response.json().catch(() => ({}));
}

export async function pingDial(): Promise<void> {
  await dialFetch("/v1/account");
}

export async function getDialStatus(): Promise<{
  account: unknown;
  numbers: unknown;
  usage: unknown;
  messages: unknown;
  errors: string[];
}> {
  const paths = {
    account: "/v1/account",
    numbers: "/v1/numbers",
    usage: "/v1/account/usage",
    messages: "/v1/messages",
  } as const;
  const entries = await Promise.all(
    Object.entries(paths).map(async ([name, path]) => {
      try {
        return [name, await dialFetch(path), ""] as const;
      } catch (error) {
        return [
          name,
          null,
          error instanceof Error ? error.message : "Dial request failed",
        ] as const;
      }
    }),
  );
  const byName = Object.fromEntries(entries.map(([name, value]) => [name, value]));
  return {
    account: byName.account ?? null,
    numbers: byName.numbers ?? null,
    usage: byName.usage ?? null,
    messages: byName.messages ?? null,
    errors: entries.map(([, , error]) => error).filter(Boolean),
  };
}
