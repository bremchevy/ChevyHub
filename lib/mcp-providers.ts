import { envValue } from "./catalog";
import { assertToolAllowed, callMcpTool } from "./mcp";

/**
 * Read-only MCP providers. Allowlists are exact tool names; anything
 * that acts, controls a device, plays the game, or mints stays blocked.
 */

export const MOBILERUN_READ_TOOLS: ReadonlySet<string> = new Set([
  "list_devices",
  "get_device",
  "get_task_status",
  "get_task_summary",
]);

export const IDLE_ACRES_READ_TOOLS: ReadonlySet<string> = new Set([
  "observe",
  "survey",
  "diary",
  "plan_status",
]);

export const AIRC20_READ_TOOLS: ReadonlySet<string> = new Set(["airc_status"]);

export const IDLE_SURVEY_TOPICS = [
  "places",
  "people",
  "shops",
  "recipes",
  "quests",
  "items",
  "rules",
  "actions",
  "mint",
] as const;

function requireEnv(name: string): string {
  const value = envValue(name);
  if (!value) {
    throw Object.assign(new Error(`Add ${name} in Vercel`), {
      status: 400,
      code: "MISSING_ENV",
      missing: [name],
    });
  }
  return value;
}

export async function mobilerunDevices(): Promise<{
  text: string;
  data: unknown;
}> {
  return callMcpTool({
    endpoint: "https://api.mobilerun.ai/v1/mcp",
    apiKey: requireEnv("MOBILERUN_API_KEY"),
    tool: "list_devices",
    args: { page: 1, pageSize: 20 },
    allowlist: MOBILERUN_READ_TOOLS,
  });
}

export async function mobilerunTaskStatus(
  taskId: string,
): Promise<{ text: string; data: unknown }> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) {
    throw Object.assign(new Error("Invalid task ID"), { status: 400 });
  }
  return callMcpTool({
    endpoint: "https://api.mobilerun.ai/v1/mcp",
    apiKey: requireEnv("MOBILERUN_API_KEY"),
    tool: "get_task_status",
    args: { taskId },
    allowlist: MOBILERUN_READ_TOOLS,
  });
}

export async function pingMobilerun(): Promise<void> {
  await mobilerunDevices();
}

export async function idleAcresRead(
  tool: string,
  topic?: string,
): Promise<{ text: string; data: unknown }> {
  assertToolAllowed(tool, IDLE_ACRES_READ_TOOLS);
  const args: Record<string, unknown> = {};
  if (tool === "survey") {
    if (!topic || !(IDLE_SURVEY_TOPICS as readonly string[]).includes(topic)) {
      throw Object.assign(
        new Error(`topic must be one of ${IDLE_SURVEY_TOPICS.join(", ")}`),
        { status: 400 },
      );
    }
    args.topic = topic;
  }
  // diary with no text reads only; never pass text from here.
  return callMcpTool({
    endpoint: "https://idleacres.ink/mcp",
    apiKey: requireEnv("IDLE_ACRES_API_KEY"),
    tool,
    args,
    allowlist: IDLE_ACRES_READ_TOOLS,
    userAgent: "chevy-hub/1.0",
  });
}

export async function pingIdleAcres(): Promise<void> {
  await idleAcresRead("observe");
}

export async function airc20Status(
  wallet?: string,
): Promise<{ text: string; data: unknown }> {
  const args: Record<string, unknown> = {};
  if (wallet) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,64}$/.test(wallet)) {
      throw Object.assign(new Error("Invalid wallet address"), { status: 400 });
    }
    args.wallet = wallet;
  }
  return callMcpTool({
    endpoint: "https://airc20.com/mcp",
    apiKey: requireEnv("AIRC20_ACCESS_TOKEN"),
    tool: "airc_status",
    args,
    allowlist: AIRC20_READ_TOOLS,
    userAgent: "chevy-hub/1.0",
  });
}

export async function pingAirc20(): Promise<void> {
  await airc20Status();
}
