import type { ImageAttachment, ProviderId } from "./types";

export type StoredMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: ImageAttachment[];
  latencyMs?: number;
  error?: boolean;
};

export type StoredChat = {
  id: string;
  title: string;
  modelKey: string;
  updatedAt: number;
  messages: StoredMessage[];
};

const CHATS_KEY = "chevy.chats.v1";
const CUSTOM_KEY = "chevy.customModels.v1";

export function loadChats(): StoredChat[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CHATS_KEY);
    return raw ? (JSON.parse(raw) as StoredChat[]) : [];
  } catch {
    return [];
  }
}

export function saveChats(chats: StoredChat[]) {
  localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 40)));
}

export function loadCustomModels(): Partial<Record<ProviderId, string>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    return raw ? (JSON.parse(raw) as Partial<Record<ProviderId, string>>) : {};
  } catch {
    return {};
  }
}

export function saveCustomModels(value: Partial<Record<ProviderId, string>>) {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(value));
}

export async function fileToAttachment(file: File): Promise<ImageAttachment> {
  const bitmap = await createImageBitmap(file);
  const max = 1280;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read image");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
  const dataUrl = canvas.toDataURL(mimeType, 0.82);
  return { mimeType, data: dataUrl.split(",")[1] ?? "" };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function formatLatency(ms?: number): string {
  if (!ms && ms !== 0) return "";
  return `${(ms / 1000).toFixed(1)}s`;
}

export async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
}
