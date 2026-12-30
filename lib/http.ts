export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function sanitizeProviderError(status: number, body: string): string {
  const clipped = body.replace(/\s+/g, " ").trim().slice(0, 280);
  if (!clipped) return `Provider returned HTTP ${status}`;
  if (/api[_-]?key|authorization|bearer|secret/i.test(clipped)) {
    return `Provider returned HTTP ${status}`;
  }
  return `Provider returned HTTP ${status}: ${clipped}`;
}

export async function readErrorBody(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}
