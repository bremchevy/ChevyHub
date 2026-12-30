import { connection } from "next/server";
import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { loadInboundLogs } from "@/lib/logs";

export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  try {
    return Response.json(await loadInboundLogs());
  } catch (error) {
    return errorResponse(error);
  }
}
