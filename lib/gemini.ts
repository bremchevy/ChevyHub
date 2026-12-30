import { envValue } from "./catalog";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";
import type { ChatMessage } from "./types";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function apiKey(): string {
  const key = envValue("GEMINI_API_KEY");
  if (!key) {
    throw Object.assign(new Error("Add GEMINI_API_KEY in Vercel"), {
      code: "MISSING_ENV",
      missing: ["GEMINI_API_KEY"],
    });
  }
  return key;
}

function toGeminiContents(messages: ChatMessage[]) {
  return messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [
        ...(message.content ? [{ text: message.content }] : []),
        ...(message.images ?? []).map((image) => ({
          inlineData: { mimeType: image.mimeType, data: image.data },
        })),
      ],
    }));
}

function extractGeminiText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || !candidates[0]) return "";
  const parts = (
    candidates[0] as { content?: { parts?: Array<{ text?: string }> } }
  ).content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.map((part) => part.text ?? "").join("");
}

async function generateContent(
  model: string,
  body: unknown,
): Promise<unknown> {
  const response = await fetchWithTimeout(
    `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey(),
      },
      body: JSON.stringify(body),
    },
    120_000,
  );
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
  return response.json();
}

export async function completeGeminiChat(options: {
  modelId: string;
  messages: ChatMessage[];
}): Promise<{ text: string }> {
  const system = options.messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n");
  const payload = await generateContent(options.modelId, {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: toGeminiContents(options.messages),
  });
  const text = extractGeminiText(payload).trim();
  if (!text) throw new Error("Gemini returned an empty reply");
  return { text };
}

export async function transcribeGeminiAudio(options: {
  mimeType: string;
  data: string;
}): Promise<{ text: string }> {
  const payload = await generateContent("gemini-transcribe-1", {
    contents: [
      {
        role: "user",
        parts: [
          { text: "Transcribe this audio verbatim." },
          { inlineData: { mimeType: options.mimeType, data: options.data } },
        ],
      },
    ],
  });
  const text = extractGeminiText(payload).trim();
  if (!text) throw new Error("Gemini returned an empty transcript");
  return { text };
}

export async function speakGeminiText(text: string): Promise<{
  mimeType: string;
  data: string;
}> {
  const payload = await generateContent("gemini-3.8-flash-lite-tts", {
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
      },
    },
  });
  const candidates = (payload as { candidates?: unknown }).candidates;
  const parts = Array.isArray(candidates)
    ? (
        candidates[0] as {
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }
      )?.content?.parts
    : undefined;
  const audio = parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!audio?.data) throw new Error("Gemini TTS returned no audio");
  return {
    mimeType: audio.mimeType || "audio/wav",
    data: audio.data,
  };
}

export async function pingGemini(): Promise<void> {
  const response = await fetchWithTimeout(
    `${GEMINI_BASE}/models?pageSize=1`,
    { headers: { "x-goog-api-key": apiKey() } },
    15_000,
  );
  if (!response.ok) {
    throw new Error(
      sanitizeProviderError(response.status, await readErrorBody(response)),
    );
  }
}
