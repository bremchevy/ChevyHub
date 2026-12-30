import { envValue, getProviderBaseUrl } from "./catalog";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";
import type { ChatMessage, ImageAttachment, ProviderId } from "./types";

type OpenAiProvider = Extract<
  ProviderId,
  "adaption" | "inferway" | "omniai" | "hcnsec"
>;

const KEY_ENV: Record<OpenAiProvider, string> = {
  adaption: "ADAPTION_API_KEY",
  inferway: "INFERWAY_API_KEY",
  omniai: "OMNIAI_API_KEY",
  hcnsec: "HCNSEC_API_KEY",
};

function toOpenAiContent(message: ChatMessage) {
  if (!message.images?.length) return message.content;
  const parts: Array<Record<string, unknown>> = [];
  if (message.content.trim()) {
    parts.push({ type: "text", text: message.content });
  }
  for (const image of message.images) {
    parts.push({
      type: "image_url",
      image_url: { url: dataUrl(image) },
    });
  }
  return parts;
}

function dataUrl(image: ImageAttachment): string {
  return `data:${image.mimeType};base64,${image.data}`;
}

function extractText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const data = payload as Record<string, unknown>;
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }
  const choices = data.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const message = (choices[0] as { message?: { content?: unknown } }).message;
    const content = message?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
        .map((part) =>
          part && typeof part === "object" && "text" in part
            ? String((part as { text?: unknown }).text ?? "")
            : "",
        )
        .join("");
    }
  }
  const output = data.output;
  if (Array.isArray(output)) {
    const texts: string[] = [];
    for (const item of output) {
      if (!item || typeof item !== "object") continue;
      const content = (item as { content?: unknown }).content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        if (part && typeof part === "object" && "text" in part) {
          texts.push(String((part as { text?: unknown }).text ?? ""));
        }
      }
    }
    if (texts.length) return texts.join("");
  }
  return "";
}

async function postJson(
  url: string,
  apiKey: string,
  body: unknown,
): Promise<{ ok: true; json: unknown } | { ok: false; error: string }> {
  const response = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    120_000,
  );
  if (!response.ok) {
    return {
      ok: false,
      error: sanitizeProviderError(response.status, await readErrorBody(response)),
    };
  }
  return { ok: true, json: await response.json() };
}

export async function completeOpenAiChat(options: {
  providerId: OpenAiProvider;
  modelId: string;
  messages: ChatMessage[];
}): Promise<{ text: string }> {
  const apiKey = envValue(KEY_ENV[options.providerId]);
  if (!apiKey) {
    throw Object.assign(new Error(`Add ${KEY_ENV[options.providerId]} in Vercel`), {
      code: "MISSING_ENV",
      missing: [KEY_ENV[options.providerId]],
    });
  }
  const base = getProviderBaseUrl(options.providerId);
  const messages = options.messages.map((message) => ({
    role: message.role,
    content: toOpenAiContent(message),
  }));

  const chat = await postJson(`${base}/chat/completions`, apiKey, {
    model: options.modelId,
    messages,
  });

  if (chat.ok) {
    const text = extractText(chat.json).trim();
    if (text) return { text };
  }

  if (options.providerId === "omniai" || options.providerId === "adaption") {
    const responses = await postJson(`${base}/responses`, apiKey, {
      model: options.modelId,
      input: options.messages.map((message) => ({
        role: message.role,
        content: message.images?.length
          ? [
              ...(message.content
                ? [{ type: "input_text", text: message.content }]
                : []),
              ...message.images.map((image) => ({
                type: "input_image",
                image_url: dataUrl(image),
              })),
            ]
          : message.content,
      })),
    });
    if (responses.ok) {
      const text = extractText(responses.json).trim();
      if (text) return { text };
      throw new Error("Provider returned an empty reply");
    }
    throw new Error(chat.ok ? responses.error : chat.error);
  }

  if (!chat.ok) throw new Error(chat.error);
  throw new Error("Provider returned an empty reply");
}

export async function pingOpenAi(providerId: OpenAiProvider): Promise<void> {
  const apiKey = envValue(KEY_ENV[providerId]);
  if (!apiKey) throw new Error(`Add ${KEY_ENV[providerId]} in Vercel`);
  const base = getProviderBaseUrl(providerId);
  const response = await fetchWithTimeout(
    `${base}/models`,
    { headers: { Authorization: `Bearer ${apiKey}` } },
    15_000,
  );
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
}
