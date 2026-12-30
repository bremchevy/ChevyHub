import { connection } from "next/server";
import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { mobilerunDevices, mobilerunTaskStatus } from "@/lib/mcp-providers";

export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  try {
    const taskId = new URL(request.url).searchParams.get("taskId");
    return Response.json(
      taskId ? await mobilerunTaskStatus(taskId) : await mobilerunDevices(),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
