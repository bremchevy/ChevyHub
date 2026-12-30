import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { speakGeminiText, transcribeGeminiAudio } from "@/lib/gemini";

export const maxDuration = 120;

export async function POST(request: Request) {
  const locked = requireUnlocked(request);
  if (locked) return locked;

  try {
    const body = (await request.json()) as {
      action?: "transcribe" | "tts";
      mimeType?: string;
      data?: string;
      text?: string;
    };

    if (body.action === "transcribe") {
      if (!body.data || !body.mimeType) {
        return Response.json({ error: "Audio is required" }, { status: 400 });
      }
      const started = Date.now();
      const result = await transcribeGeminiAudio({
        mimeType: body.mimeType,
        data: body.data,
      });
      return Response.json({ ...result, latencyMs: Date.now() - started });
    }

    if (body.action === "tts") {
      const text = body.text?.trim() ?? "";
      if (!text) {
        return Response.json({ error: "text is required" }, { status: 400 });
      }
      const started = Date.now();
      const audio = await speakGeminiText(text.slice(0, 1200));
      return Response.json({ ...audio, latencyMs: Date.now() - started });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return errorResponse(error);
  }
}
