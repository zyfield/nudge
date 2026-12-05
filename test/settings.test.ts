import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSettings, saveSettings } from "../src/shared/settings";

const store = new Map<string, unknown>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        async get(keys: string[]) {
          const out: Record<string, unknown> = {};
          for (const key of keys) if (store.has(key)) out[key] = store.get(key);
          return out;
        },
        async set(items: Record<string, unknown>) {
          for (const [key, value] of Object.entries(items)) store.set(key, value);
        },
      },
    },
  });
});

describe("settings", () => {
  it("returns defaults when nothing is stored", async () => {
    expect(await getSettings()).toEqual({ apiKey: "", model: "deepseek-flash" });
  });

  it("persists a partial patch without dropping the key", async () => {
    await saveSettings({ apiKey: "sk-test" });
    await saveSettings({ model: "deepseek-v4-pro" });
    expect(await getSettings()).toEqual({ apiKey: "sk-test", model: "deepseek-v4-pro" });
  });
});
