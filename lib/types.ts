export type ProviderId =
  | "adaption"
  | "inferway"
  | "omniai"
  | "gemini"
  | "hcnsec"
  | "exa"
  | "agentphone"
  | "retell"
  | "devin"
  | "mobilerun"
  | "idleacres"
  | "airc20"
  | "dial"
  | "webfetch";

export type ChatRole = "user" | "assistant" | "system";

export type ImageAttachment = {
  mimeType: string;
  data: string;
};

export type ChatMessage = {
  role: ChatRole;
  content: string;
  images?: ImageAttachment[];
};

export type ModelOption = {
  id: string;
  label: string;
  shortLabel: string;
  providerId: ProviderId;
  providerLabel: string;
  modelId: string;
  vision: boolean;
  privacy?: "omniai" | "gemini";
};

export type ProviderStatus = {
  id: ProviderId;
  name: string;
  configured: boolean;
  envVars: string[];
  missing: string[];
  detail: string;
  live?: "ok" | "error" | "skipped";
  liveMessage?: string;
  latencyMs?: number;
};

export type ChatSuccess = {
  text: string;
  latencyMs: number;
  modelId: string;
  providerId: ProviderId;
};

export type ApiErrorBody = {
  error: string;
  code?: string;
  missing?: string[];
};
