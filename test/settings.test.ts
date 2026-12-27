import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSettings,
  hasPrivacyConsent,
  normalizeModel,
  parseBaseUrl,
  PRIVACY_VERSION,
  saveSettings,
} from "../src/shared/settings";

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
    expect(await getSettings()).toEqual({
      apiKey: "",
      model: "deepseek-flash",
      baseUrl: "https://api.deepseek.com",
      privacyConsentVersion: 0,
    });
  });

  it("persists a partial patch without dropping the key", async () => {
    await saveSettings({ apiKey: "sk-test" });
    await saveSettings({ model: "deepseek-v4-pro" });
    expect(await getSettings()).toEqual({
      apiKey: "sk-test",
      model: "deepseek-v4-pro",
      baseUrl: "https://api.deepseek.com",
      privacyConsentVersion: 0,
    });
  });

  it("tracks the privacy acknowledgment version", async () => {
    expect(hasPrivacyConsent({ privacyConsentVersion: 0 })).toBe(false);
    expect(hasPrivacyConsent({ privacyConsentVersion: PRIVACY_VERSION })).toBe(true);

    await saveSettings({ privacyConsentVersion: PRIVACY_VERSION });
    expect((await getSettings()).privacyConsentVersion).toBe(1);
  });

  it("treats an unusable stored consent version as zero", async () => {
    store.set("privacyConsentVersion", -1);
    expect((await getSettings()).privacyConsentVersion).toBe(0);

    store.set("privacyConsentVersion", "yes");
    expect((await getSettings()).privacyConsentVersion).toBe(0);
  });

  it("keeps a saved base URL and preserves an unusable stored value for correction", async () => {
    await saveSettings({ baseUrl: "https://openrouter.ai/api/v1" });
    expect((await getSettings()).baseUrl).toBe("https://openrouter.ai/api/v1");

    store.set("baseUrl", "ftp://nope");
    expect((await getSettings()).baseUrl).toBe("ftp://nope");
  });

  it("keeps a previously valid remote HTTP endpoint visible instead of switching to DeepSeek", async () => {
    store.set("baseUrl", "http://my-proxy/v1");
    expect((await getSettings()).baseUrl).toBe("http://my-proxy/v1");
  });

  it("keeps a custom model name and trims it", async () => {
    await saveSettings({ model: "  openai/gpt-4o-mini  " });
    expect((await getSettings()).model).toBe("openai/gpt-4o-mini");

    store.set("model", "");
    expect((await getSettings()).model).toBe("deepseek-flash");
  });
});

describe("normalizeModel", () => {
  it("trims, defaults and caps the id", () => {
    expect(normalizeModel(" deepseek-v4-pro ")).toBe("deepseek-v4-pro");
    expect(normalizeModel("")).toBe("deepseek-flash");
    expect(normalizeModel(undefined)).toBe("deepseek-flash");
    expect(normalizeModel("x".repeat(200))).toHaveLength(100);
  });
});

describe("parseBaseUrl", () => {
  it("assumes https for a bare host", () => {
    expect(parseBaseUrl("api.deepseek.com")).toBe("https://api.deepseek.com");
  });

  it("drops trailing slashes and a pasted /chat/completions", () => {
    expect(parseBaseUrl("https://openrouter.ai/api/v1/")).toBe("https://openrouter.ai/api/v1");
    expect(parseBaseUrl("https://openrouter.ai/api/v1/chat/completions")).toBe(
      "https://openrouter.ai/api/v1",
    );
  });

  it("keeps http for a local service", () => {
    expect(parseBaseUrl("http://localhost:11434/v1")).toBe("http://localhost:11434/v1");
  });

  it("keeps http for loopback IP but rejects remote plain HTTP", () => {
    expect(parseBaseUrl("http://127.0.0.1:11434/v1")).toBe("http://127.0.0.1:11434/v1");
    expect(parseBaseUrl("http://openrouter.ai/api/v1")).toBeNull();
    expect(parseBaseUrl("https://openrouter.ai/api/v1")).toBe("https://openrouter.ai/api/v1");
  });

  it("drops query and hash", () => {
    expect(parseBaseUrl("https://x.dev/v1?token=1#top")).toBe("https://x.dev/v1");
  });

  it("rejects empty input and non-http schemes", () => {
    expect(parseBaseUrl("")).toBeNull();
    expect(parseBaseUrl("   ")).toBeNull();
    expect(parseBaseUrl("ftp://x.dev")).toBeNull();
  });
});
