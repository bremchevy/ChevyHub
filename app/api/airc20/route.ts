import { connection } from "next/server";
import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { airc20Status } from "@/lib/mcp-providers";

export const maxDuration = 60;

// Status only. Mint tools are blocked in the allowlist (lib/mcp-providers).
export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  try {
    const wallet = new URL(request.url).searchParams.get("wallet") ?? undefined;
    return Response.json(await airc20Status(wallet));
  } catch (error) {
    return errorResponse(error);
  }
}
