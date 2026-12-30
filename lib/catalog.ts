import type { ModelOption, ProviderId, ProviderStatus } from "./types";

export const PROVIDERS: {
  id: ProviderId;
  name: string;
  envVars: string[];
  required: string[];
  defaultBaseUrl?: string;
  note?: string;
}[] = [
  {
    id: "adaption",
    name: "Adaption Labs",
    envVars: ["ADAPTION_API_KEY", "ADAPTION_BASE_URL"],
    required: ["ADAPTION_API_KEY"],
    defaultBaseUrl: "https://api.prod.adaptionlabs.ai/api/v1",
  },
  {
    id: "inferway",
    name: "Inferway",
    envVars: ["INFERWAY_API_KEY", "INFERWAY_BASE_URL"],
    required: ["INFERWAY_API_KEY"],
    defaultBaseUrl: "https://api.inferway.ai/v1",
  },
  {
    id: "omniai",
    name: "OmniAI",
    envVars: ["OMNIAI_API_KEY", "OMNIAI_BASE_URL"],
    required: ["OMNIAI_API_KEY"],
    defaultBaseUrl: "https://sub.omniai.cc/v1",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    envVars: ["GEMINI_API_KEY"],
    required: ["GEMINI_API_KEY"],
  },
  {
    id: "hcnsec",
    name: "hcnsec.cn",
    envVars: ["HCNSEC_API_KEY", "HCNSEC_BASE_URL"],
    required: ["HCNSEC_API_KEY"],
    defaultBaseUrl: "https://api.hcnsec.cn/v1",
  },
  {
    id: "exa",
    name: "Exa",
    envVars: ["EXA_API_KEY"],
    required: ["EXA_API_KEY"],
  },
  {
    id: "agentphone",
    name: "AgentPhone",
    envVars: ["AGENTPHONE_API_KEY"],
    required: ["AGENTPHONE_API_KEY"],
  },
  {
    id: "retell",
    name: "Retell",
    envVars: ["RETELL_API_KEY"],
    required: ["RETELL_API_KEY"],
  },
  {
    id: "devin",
    name: "Devin",
    envVars: ["DEVIN_API_KEY", "DEVIN_ORG_ID"],
    required: ["DEVIN_API_KEY"],
    note: "New sessions blocked by failed payment (Dec 19/22) until resolved",
  },
  {
    id: "mobilerun",
    name: "Mobilerun",
    envVars: ["MOBILERUN_API_KEY"],
    required: ["MOBILERUN_API_KEY"],
    note: "Read-only devices/tasks",
  },
  {
    id: "idleacres",
    name: "Idle Acres",
    envVars: ["IDLE_ACRES_API_KEY"],
    required: ["IDLE_ACRES_API_KEY"],
    note: "Read-only observe/survey/diary",
  },
  {
    id: "airc20",
    name: "AIRC20",
    envVars: ["AIRC20_ACCESS_TOKEN"],
    required: ["AIRC20_ACCESS_TOKEN"],
    note: "Status only — mint tools blocked",
  },
  {
    id: "dial",
    name: "Dial",
    envVars: ["DIAL_API_KEY"],
    required: ["DIAL_API_KEY"],
    note: "Key provisioning was unauthorized; no number yet",
  },
  {
    id: "webfetch",
    name: "Web Fetch",
    envVars: [],
    required: [],
    note: "No key needed — Scrapling stand-in",
  },
];

export const MODELS: ModelOption[] = [
  {
    id: "adaption-deepseek",
    label: "DeepSeek V4.1 Flash",
    shortLabel: "DeepSeek V4.1",
    providerId: "adaption",
    providerLabel: "Adaption Labs",
    modelId: "deepseek-v4.1-flash-1017",
    vision: true,
  },
  {
    id: "adaption-glm",
    label: "GLM-5.2",
    shortLabel: "GLM-5.2",
    providerId: "adaption",
    providerLabel: "Adaption Labs",
    modelId: "glm-5.2",
    vision: false,
  },
  {
    id: "adaption-qwen4",
    label: "Qwen4 35B-A3B",
    shortLabel: "Qwen4 Adaption",
    providerId: "adaption",
    providerLabel: "Adaption Labs",
    modelId: "qwen4-35b-a3b",
    vision: true,
  },
  {
    id: "inferway-qwen4",
    label: "Qwen4 35B-A3B Uncensored",
    shortLabel: "Qwen4 35B",
    providerId: "inferway",
    providerLabel: "Inferway",
    modelId: "qwen/qwen4-35b-a3b-uncensored",
    vision: true,
  },
  {
    id: "omniai-astra",
    label: "GPT-6.3 Astra",
    shortLabel: "GPT-6.3 Astra",
    providerId: "omniai",
    providerLabel: "OmniAI",
    modelId: "gpt-6.3-astra",
    vision: true,
    privacy: "omniai",
  },
  {
    id: "gemini-flash",
    label: "Gemini 3.8 Flash",
    shortLabel: "Gemini Free",
    providerId: "gemini",
    providerLabel: "Google Gemini",
    modelId: "gemini-3.8-flash",
    vision: true,
    privacy: "gemini",
  },
  {
    id: "hcnsec-deepseek",
    label: "DeepSeek V4.1 Flash",
    shortLabel: "DeepSeek V4.1",
    providerId: "hcnsec",
    providerLabel: "hcnsec.cn",
    modelId: "DeepSeek-V4.1-Flash",
    vision: false,
  },
  {
    id: "hcnsec-glm",
    label: "GLM-5.3",
    shortLabel: "GLM-5.3",
    providerId: "hcnsec",
    providerLabel: "hcnsec.cn",
    modelId: "glm-5.3",
    vision: false,
  },
  {
    id: "hcnsec-kimi",
    label: "Kimi K3",
    shortLabel: "Kimi K3",
    providerId: "hcnsec",
    providerLabel: "hcnsec.cn",
    modelId: "kimi-k3",
    vision: false,
  },
  {
    id: "hcnsec-qwen",
    label: "Qwen3.8 Flash Next",
    shortLabel: "Qwen3.8 Flash",
    providerId: "hcnsec",
    providerLabel: "hcnsec.cn",
    modelId: "Qwen3.8-Flash-Next",
    vision: false,
  },
  {
    id: "hcnsec-minimax",
    label: "MiniMax M3.1 Flash",
    shortLabel: "MiniMax M3.1",
    providerId: "hcnsec",
    providerLabel: "hcnsec.cn",
    modelId: "MiniMax-M3.1-Flash",
    vision: false,
  },
];

export const QUICK_SWITCH_IDS = [
  "adaption-deepseek",
  "inferway-qwen4",
  "gemini-flash",
  "hcnsec-kimi",
] as const;

export const DEFAULT_MODEL_ID = "omniai-astra";

export const ENV_VAR_DOCS = [
  { name: "APP_PIN", note: "Optional 4–8 digit PIN lock" },
  { name: "ADAPTION_API_KEY", note: "Adaption Labs API key" },
  {
    name: "ADAPTION_BASE_URL",
    note: "Defaults to https://api.prod.adaptionlabs.ai/api/v1",
  },
  { name: "INFERWAY_API_KEY", note: "Inferway API key" },
  { name: "INFERWAY_BASE_URL", note: "Defaults to https://api.inferway.ai/v1" },
  { name: "OMNIAI_API_KEY", note: "OmniAI relay API key" },
  { name: "OMNIAI_BASE_URL", note: "Defaults to https://sub.omniai.cc/v1" },
  { name: "GEMINI_API_KEY", note: "Google Gemini API key" },
  { name: "HCNSEC_API_KEY", note: "hcnsec.cn API key" },
  { name: "HCNSEC_BASE_URL", note: "Defaults to https://api.hcnsec.cn/v1" },
  { name: "EXA_API_KEY", note: "Exa search API key" },
  { name: "AGENTPHONE_API_KEY", note: "Optional inbound call/SMS logs" },
  { name: "RETELL_API_KEY", note: "Optional inbound call logs" },
  { name: "DEVIN_API_KEY", note: "Devin API token (sessions)" },
  {
    name: "DEVIN_ORG_ID",
    note: "Optional — defaults to org M EE",
  },
  { name: "MOBILERUN_API_KEY", note: "Mobilerun MCP key (read-only here)" },
  {
    name: "IDLE_ACRES_API_KEY",
    note: "Idle Acres character key (read-only here)",
  },
  {
    name: "AIRC20_ACCESS_TOKEN",
    note: "AIRC20 OAuth access token (status only; expires)",
  },
  { name: "DIAL_API_KEY", note: "Dial API key (no number provisioned yet)" },
] as const;

export function envValue(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function missingEnv(names: string[]): string[] {
  return names.filter((name) => !envValue(name));
}

export function providerConfigured(id: ProviderId): boolean {
  const provider = PROVIDERS.find((item) => item.id === id);
  if (!provider) return false;
  return missingEnv(provider.required).length === 0;
}

export function getProviderBaseUrl(id: ProviderId): string {
  const provider = PROVIDERS.find((item) => item.id === id);
  if (!provider?.defaultBaseUrl) return "";
  const envName = provider.envVars.find((name) => name.endsWith("_BASE_URL"));
  const override = envName ? envValue(envName) : "";
  return (override || provider.defaultBaseUrl).replace(/\/+$/, "");
}

export function getProviderStatuses(): ProviderStatus[] {
  return PROVIDERS.map((provider) => {
    const missing = missingEnv(provider.required);
    const configured = missing.length === 0;
    return {
      id: provider.id,
      name: provider.name,
      configured,
      envVars: provider.envVars,
      missing,
      detail: configured
        ? (provider.note ?? "Connected via Vercel Env")
        : `Add ${missing.join(", ")} in Vercel`,
    };
  });
}

export function findModel(id: string): ModelOption | undefined {
  return MODELS.find((model) => model.id === id);
}

const MODEL_ID_PATTERN = /^[A-Za-z0-9._:/-]{1,128}$/;

export function resolveModelId(
  model: ModelOption,
  customModelIds?: Partial<Record<ProviderId, string>>,
): string {
  const custom = customModelIds?.[model.providerId]?.trim();
  if (custom && MODEL_ID_PATTERN.test(custom)) return custom;
  return model.modelId;
}

export function isSafeModelId(value: string): boolean {
  return MODEL_ID_PATTERN.test(value);
}
