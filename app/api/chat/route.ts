import { requireUnlocked } from "@/lib/auth";
import { errorResponse, runChat, validateMessages } from "@/lib/chat";
import type { ProviderId } from "@/lib/types";

export const maxDuration = 120;

export async function POST(request: Request) {
  const locked = requireUnlocked(request);
  if (locked) return locked;

  try {
    const body = (await request.json()) as {
      modelKey?: string;
      messages?: unknown;
      customModelIds?: Partial<Record<ProviderId, string>>;
    };
    if (!body.modelKey) {
      return Response.json({ error: "modelKey is required" }, { status: 400 });
    }
    const messages = validateMessages(body.messages);
    const result = await runChat({
      modelKey: body.modelKey,
      messages,
      customModelIds: body.customModelIds,
    });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
