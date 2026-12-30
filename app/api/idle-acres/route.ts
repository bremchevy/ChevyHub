import { connection } from "next/server";
import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { idleAcresRead } from "@/lib/mcp-providers";

export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  try {
    const params = new URL(request.url).searchParams;
    const tool = params.get("tool") ?? "observe";
    return Response.json(
      await idleAcresRead(tool, params.get("topic") ?? undefined),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
