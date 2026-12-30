import { connection } from "next/server";
import { requirePinForAction, requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { createDevinSession, listDevinSessions } from "@/lib/devin";

export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  try {
    const limit = Number(new URL(request.url).searchParams.get("limit") ?? 10);
    return Response.json(await listDevinSessions(limit));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const blocked = requirePinForAction(request);
  if (blocked) return blocked;
  try {
    const body = (await request.json()) as { prompt?: string; title?: string };
    if (!body.prompt?.trim()) {
      return Response.json({ error: "prompt is required" }, { status: 400 });
    }
    return Response.json(
      await createDevinSession({ prompt: body.prompt, title: body.title }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
