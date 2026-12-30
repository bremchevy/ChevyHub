import { requirePinForAction } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { fetchReadablePage } from "@/lib/webfetch";

export const maxDuration = 60;

export async function POST(request: Request) {
  const blocked = requirePinForAction(request);
  if (blocked) return blocked;
  try {
    const body = (await request.json()) as { url?: string };
    if (!body.url?.trim()) {
      return Response.json({ error: "url is required" }, { status: 400 });
    }
    const started = Date.now();
    const page = await fetchReadablePage(body.url);
    return Response.json({ ...page, latencyMs: Date.now() - started });
  } catch (error) {
    return errorResponse(error);
  }
}
