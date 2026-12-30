import { connection } from "next/server";
import { requireUnlocked } from "@/lib/auth";
import { configuredSnapshot, pingProviders } from "@/lib/status";

export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  return Response.json(configuredSnapshot());
}

export async function POST(request: Request) {
  const locked = requireUnlocked(request);
  if (locked) return locked;
  const providers = await pingProviders();
  return Response.json({
    ...configuredSnapshot(),
    providers,
    pingedAt: new Date().toISOString(),
  });
}
