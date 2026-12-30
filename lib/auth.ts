import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "chevy_hub_session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14;

export function getConfiguredPin(): string | null {
  const pin = process.env.APP_PIN?.trim() ?? "";
  return pin.length > 0 ? pin : null;
}

export function isPinRequired(): boolean {
  return getConfiguredPin() !== null;
}

function signingKey(pin: string): Buffer {
  return createHmac("sha256", pin).update("chevy-hub-session-v1").digest();
}

export function signSession(pin: string, now = Date.now()): string {
  const exp = now + SESSION_MAX_AGE_SEC * 1000;
  const nonce = randomBytes(16).toString("hex");
  const payload = `${exp}.${nonce}`;
  const sig = createHmac("sha256", signingKey(pin)).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifySession(
  token: string | undefined,
  pin: string,
  now = Date.now(),
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expRaw, nonce, sig] = parts;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < now) return false;
  if (!/^[0-9a-f]+$/.test(nonce) || !/^[0-9a-f]+$/.test(sig)) return false;
  const payload = `${expRaw}.${nonce}`;
  const expected = createHmac("sha256", signingKey(pin))
    .update(payload)
    .digest("hex");
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function pinsMatch(input: string, expected: string): boolean {
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

export function readCookie(
  cookieHeader: string | null,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function isUnlocked(request: Request): boolean {
  const pin = getConfiguredPin();
  if (!pin) return true;
  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  return verifySession(token, pin);
}

export function unauthorizedResponse(): Response {
  return Response.json(
    { error: "PIN required", code: "PIN_REQUIRED" },
    { status: 401 },
  );
}

export function requireUnlocked(request: Request): Response | null {
  return isUnlocked(request) ? null : unauthorizedResponse();
}

/**
 * Fail-closed gate for routes that spend money or act (create Devin
 * sessions, send follow-ups, fetch arbitrary URLs). Unlike read-only
 * routes, these refuse to run at all when APP_PIN is not configured,
 * so a public deployment URL can never become an open wallet.
 */
export function requirePinForAction(request: Request): Response | null {
  if (!getConfiguredPin()) {
    return Response.json(
      {
        error:
          "Set APP_PIN in Vercel before using actions that spend money or act",
        code: "PIN_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }
  return requireUnlocked(request);
}

export function sessionCookieOptions(unlocked: boolean) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: unlocked ? SESSION_MAX_AGE_SEC : 0,
  };
}
