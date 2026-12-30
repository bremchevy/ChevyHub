import { requireUnlocked } from "@/lib/auth";
import { findModel } from "@/lib/catalog";
import { errorResponse, runChat, validateMessages } from "@/lib/chat";
import type { ProviderId } from "@/lib/types";

export const maxDuration = 120;

export async function POST(request: Request) {
  const locked = requireUnlocked(request);
  if (locked) return locked;

  try {
    const body = (await request.json()) as {
      leftModelKey?: string;
      rightModelKey?: string;
      messages?: unknown;
      prompt?: string;
      customModelIds?: Partial<Record<ProviderId, string>>;
    };

    const left = body.leftModelKey ? findModel(body.leftModelKey) : undefined;
    const right = body.rightModelKey ? findModel(body.rightModelKey) : undefined;
    if (!left || !right) {
      return Response.json({ error: "Pick two models" }, { status: 400 });
    }
    if (left.providerId === right.providerId) {
      return Response.json(
        { error: "Pick models from different providers" },
        { status: 400 },
      );
    }

    const messages = body.messages
      ? validateMessages(body.messages)
      : validateMessages([{ role: "user", content: body.prompt ?? "" }]);

    const [leftResult, rightResult] = await Promise.allSettled([
      runChat({
        modelKey: left.id,
        messages,
        customModelIds: body.customModelIds,
      }),
      runChat({
        modelKey: right.id,
        messages,
        customModelIds: body.customModelIds,
      }),
    ]);

    return Response.json({
      left:
        leftResult.status === "fulfilled"
          ? leftResult.value
          : {
              error:
                leftResult.reason instanceof Error
                  ? leftResult.reason.message
                  : "Left model failed",
            },
      right:
        rightResult.status === "fulfilled"
          ? rightResult.value
          : {
              error:
                rightResult.reason instanceof Error
                  ? rightResult.reason.message
                  : "Right model failed",
            },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
