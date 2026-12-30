import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  SESSION_COOKIE,
  getConfiguredPin,
  isPinRequired,
  isUnlocked,
  pinsMatch,
  sessionCookieOptions,
  signSession,
} from "@/lib/auth";

export async function GET(request: Request) {
  await connection();
  return Response.json({
    pinRequired: isPinRequired(),
    unlocked: isUnlocked(request),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    pin?: string;
    action?: string;
  };
  const cookieStore = await cookies();

  if (body.action === "lock") {
    cookieStore.set(SESSION_COOKIE, "", sessionCookieOptions(false));
    return Response.json({ ok: true, unlocked: false, pinRequired: isPinRequired() });
  }

  const configured = getConfiguredPin();
  if (!configured) {
    return Response.json({
      ok: true,
      unlocked: true,
      pinRequired: false,
    });
  }

  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  if (!/^\d{4,8}$/.test(pin) || !pinsMatch(pin, configured)) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return Response.json({ error: "Incorrect PIN", code: "BAD_PIN" }, { status: 401 });
  }

  cookieStore.set(SESSION_COOKIE, signSession(configured), sessionCookieOptions(true));
  return Response.json({ ok: true, unlocked: true, pinRequired: true });
}
