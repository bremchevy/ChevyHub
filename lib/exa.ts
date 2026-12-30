import { envValue } from "./catalog";
import { fetchWithTimeout, readErrorBody, sanitizeProviderError } from "./http";

export type ExaResult = {
  title: string;
  url: string;
  domain: string;
  publishedDate?: string;
  highlights: string[];
};

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export async function searchExa(query: string): Promise<ExaResult[]> {
  const apiKey = envValue("EXA_API_KEY");
  if (!apiKey) {
    throw Object.assign(new Error("Add EXA_API_KEY in Vercel"), {
      status: 400,
      code: "MISSING_ENV",
      missing: ["EXA_API_KEY"],
    });
  }
  const response = await fetchWithTimeout(
    "https://api.exa.ai/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        query,
        type: "auto",
        numResults: 8,
        contents: { highlights: true },
      }),
    },
    30_000,
  );
  if (!response.ok) {
    throw Object.assign(
      new Error(
        sanitizeProviderError(response.status, await readErrorBody(response)),
      ),
      { status: 502 },
    );
  }
  const payload = (await response.json()) as {
    results?: Array<{
      title?: string;
      url?: string;
      publishedDate?: string;
      highlights?: string[];
    }>;
  };
  return (payload.results ?? []).map((result) => ({
    title: result.title || result.url || "Untitled",
    url: result.url || "",
    domain: domainOf(result.url || ""),
    publishedDate: result.publishedDate,
    highlights: result.highlights ?? [],
  }));
}

export async function pingExa(): Promise<void> {
  await searchExa("Chevy Hub connectivity check");
}
