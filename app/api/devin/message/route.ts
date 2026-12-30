import { requirePinForAction } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { sendDevinMessage } from "@/lib/devin";

export const maxDuration = 60;

export async function POST(request: Request) {
  const blocked = requirePinForAction(request);
  if (blocked) return blocked;
  try {
    const body = (await request.json()) as {
      sessionId?: string;
      message?: string;
    };
    if (!body.sessionId || !body.message?.trim()) {
      return Response.json(
        { error: "sessionId and message are required" },
        { status: 400 },
      );
    }
    return Response.json(
      await sendDevinMessage({
        sessionId: body.sessionId,
        message: body.message,
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
