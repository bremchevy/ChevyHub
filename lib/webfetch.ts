import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Vercel-safe stand-in for Scrapling (which is local-only): fetch one
 * public URL server-side and return its title + readable text.
 * SSRF guards: http/https only, no credentials, no private/local/
 * metadata hosts, DNS answers checked, redirects re-validated,
 * response size and time capped.
 */

const MAX_BYTES = 1_000_000;
const MAX_TEXT_CHARS = 20_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 15_000;

export function isPrivateIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true; // link-local + cloud metadata
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fe8") || lower.startsWith("fe9")) return true;
    if (lower.startsWith("fea") || lower.startsWith("feb")) return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
    if (lower.startsWith("::ffff:")) {
      return isPrivateIp(lower.slice("::ffff:".length));
    }
    return false;
  }
  return true; // unparseable: fail closed
}

export function validateFetchUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw Object.assign(new Error("Invalid URL"), { status: 400 });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw Object.assign(new Error("Only http/https URLs are allowed"), {
      status: 400,
    });
  }
  if (url.username || url.password) {
    throw Object.assign(new Error("URLs with credentials are not allowed"), {
      status: 400,
    });
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw Object.assign(new Error("Local/internal hosts are blocked"), {
      status: 400,
    });
  }
  if (isIP(host) && isPrivateIp(host)) {
    throw Object.assign(new Error("Private/reserved IPs are blocked"), {
      status: 400,
    });
  }
  return url;
}

async function assertPublicHost(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return; // already checked in validateFetchUrl
  const answers = await lookup(host, { all: true, verbatim: true }).catch(
    () => {
      throw Object.assign(new Error("Could not resolve host"), { status: 400 });
    },
  );
  if (answers.length === 0 || answers.some((answer) => isPrivateIp(answer.address))) {
    throw Object.assign(new Error("Host resolves to a private/reserved IP"), {
      status: 400,
    });
  }
}

export function extractReadableText(html: string): {
  title: string;
  text: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeEntities(stripTags(titleMatch?.[1] ?? "")).trim();
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const text = decodeEntities(stripTags(body))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);
  return { title, text };
}

function stripTags(value: string): string {
  return value
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Math.min(0x10ffff, Number(code) || 32)),
    );
}

export async function fetchReadablePage(rawUrl: string): Promise<{
  url: string;
  title: string;
  text: string;
  status: number;
}> {
  let url = validateFetchUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicHost(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "chevy-hub/1.0 (+web fetch)",
          Accept: "text/html, text/plain, application/json;q=0.8",
        },
      });
    } catch {
      throw Object.assign(new Error("Fetch failed or timed out"), {
        status: 502,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        throw Object.assign(new Error("Too many redirects"), { status: 502 });
      }
      url = validateFetchUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) {
      throw Object.assign(
        new Error(`Page returned HTTP ${response.status}`),
        { status: 502 },
      );
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (
      !/text\/html|text\/plain|application\/json|application\/xhtml/.test(
        contentType,
      )
    ) {
      throw Object.assign(
        new Error(`Unsupported content type: ${contentType || "unknown"}`),
        { status: 415 },
      );
    }
    const body = await readCapped(response);
    const { title, text } = contentType.includes("html") ||
      contentType.includes("xhtml")
      ? extractReadableText(body)
      : { title: "", text: body.slice(0, MAX_TEXT_CHARS) };
    return { url: url.toString(), title, text, status: response.status };
  }
  throw Object.assign(new Error("Too many redirects"), { status: 502 });
}

async function readCapped(response: Response): Promise<string> {
  if (!response.body) return (await response.text()).slice(0, MAX_BYTES);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error("Page is larger than 1 MB"), {
        status: 413,
      });
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(
    Uint8Array.from(chunks.flatMap((chunk) => [...chunk])),
  );
}
