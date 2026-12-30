import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { searchExa } from "@/lib/exa";

export async function POST(request: Request) {
  const locked = requireUnlocked(request);
  if (locked) return locked;

  try {
    const body = (await request.json()) as { query?: string };
    const query = body.query?.trim() ?? "";
    if (!query) {
      return Response.json({ error: "query is required" }, { status: 400 });
    }
    const started = Date.now();
    const results = await searchExa(query);
    return Response.json({ results, latencyMs: Date.now() - started });
  } catch (error) {
    return errorResponse(error);
  }
}
