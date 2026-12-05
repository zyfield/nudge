export type ModelId = "deepseek-flash" | "deepseek-v4-pro";

export type Settings = { apiKey: string; model: ModelId };

export const DEFAULT_SETTINGS: Settings = { apiKey: "", model: "deepseek-flash" };

export async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(["apiKey", "model"]);
  return {
    apiKey: typeof stored.apiKey === "string" ? stored.apiKey : DEFAULT_SETTINGS.apiKey,
    model: stored.model === "deepseek-v4-pro" ? "deepseek-v4-pro" : "deepseek-flash",
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set(next);
}
