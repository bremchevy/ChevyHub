import { findModel, providerConfigured, resolveModelId } from "./catalog";
import { completeGeminiChat } from "./gemini";
import { completeOpenAiChat } from "./openai";
import type { ChatMessage, ChatSuccess, ProviderId } from "./types";

const MAX_IMAGE_CHARS = 1_800_000;

export function validateMessages(messages: unknown): ChatMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw Object.assign(new Error("messages are required"), { status: 400 });
  }
  if (messages.length > 40) {
    throw Object.assign(new Error("Too many messages"), { status: 400 });
  }
  return messages.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw Object.assign(new Error(`Invalid message at ${index}`), {
        status: 400,
      });
    }
    const message = raw as ChatMessage;
    if (!["user", "assistant", "system"].includes(message.role)) {
      throw Object.assign(new Error(`Invalid role at ${index}`), { status: 400 });
    }
    const content = typeof message.content === "string" ? message.content : "";
    const images = Array.isArray(message.images)
      ? message.images.slice(0, 4).map((image) => {
          if (
            !image ||
            typeof image.mimeType !== "string" ||
            typeof image.data !== "string" ||
            !image.mimeType.startsWith("image/")
          ) {
            throw Object.assign(new Error("Invalid image attachment"), {
              status: 400,
            });
          }
          if (image.data.length > MAX_IMAGE_CHARS) {
            throw Object.assign(new Error("Image is too large"), { status: 400 });
          }
          return { mimeType: image.mimeType, data: image.data };
        })
      : undefined;
    if (!content.trim() && !images?.length) {
      throw Object.assign(new Error("Message content is required"), {
        status: 400,
      });
    }
    return { role: message.role, content, images };
  });
}

export async function runChat(options: {
  modelKey: string;
  messages: ChatMessage[];
  customModelIds?: Partial<Record<ProviderId, string>>;
}): Promise<ChatSuccess> {
  const model = findModel(options.modelKey);
  if (!model) {
    throw Object.assign(new Error("Unknown model"), { status: 400 });
  }
  if (!providerConfigured(model.providerId)) {
    const missing =
      model.providerId === "gemini"
        ? ["GEMINI_API_KEY"]
        : model.providerId === "adaption"
          ? ["ADAPTION_API_KEY"]
          : model.providerId === "inferway"
            ? ["INFERWAY_API_KEY"]
            : model.providerId === "omniai"
              ? ["OMNIAI_API_KEY"]
              : ["HCNSEC_API_KEY"];
    throw Object.assign(new Error(`Add ${missing[0]} in Vercel`), {
      status: 400,
      code: "MISSING_ENV",
      missing,
    });
  }

  const modelId = resolveModelId(model, options.customModelIds);
  const started = Date.now();
  const result =
    model.providerId === "gemini"
      ? await completeGeminiChat({ modelId, messages: options.messages })
      : await completeOpenAiChat({
          providerId: model.providerId as
            | "adaption"
            | "inferway"
            | "omniai"
            | "hcnsec",
          modelId,
          messages: options.messages,
        });

  return {
    text: result.text,
    latencyMs: Date.now() - started,
    modelId,
    providerId: model.providerId,
  };
}

export function errorResponse(error: unknown): Response {
  const err = error as {
    message?: string;
    status?: number;
    code?: string;
    missing?: string[];
  };
  const status = err.status ?? (err.code === "MISSING_ENV" ? 400 : 502);
  return Response.json(
    {
      error: err.message || "Request failed",
      code: err.code,
      missing: err.missing,
    },
    { status },
  );
}
