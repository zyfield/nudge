import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const setAccessLevel = vi.fn(async () => {});
const get = vi.fn(async () => ({
  apiKey: "sk-test",
  model: "deepseek-flash",
  baseUrl: "https://api.deepseek.com",
  privacyConsentVersion: 0,
}));

beforeEach(() => {
  vi.resetModules();
  setAccessLevel.mockClear();
  get.mockClear();
  vi.stubGlobal("chrome", {
    storage: { local: { get, set: vi.fn(), setAccessLevel } },
    runtime: {
      onConnect: { addListener: vi.fn() },
      onMessage: { addListener: vi.fn() },
      openOptionsPage: vi.fn(),
    },
    action: { onClicked: { addListener: vi.fn() } },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("background startup", () => {
  it("restricts local storage access and refuses a connection test without consent", async () => {
    const { testConnection } = await import("../src/background/index");

    expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
    expect(await testConnection()).toEqual({ ok: false, code: "no_consent" });
  });

  it("refuses a connection test for a stored remote HTTP endpoint", async () => {
    get.mockResolvedValueOnce({
      apiKey: "sk-test",
      model: "deepseek-flash",
      baseUrl: "http://my-proxy/v1",
      privacyConsentVersion: 1,
    });
    const { testConnection } = await import("../src/background/index");

    expect(await testConnection()).toEqual({ ok: false, code: "invalid_endpoint" });
  });
});
