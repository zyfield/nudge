import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const html = readFileSync("src/options/options.html", "utf8");
const store = new Map<string, unknown>();
const set = vi.fn(async (items: Record<string, unknown>) => {
  for (const [key, value] of Object.entries(items)) store.set(key, value);
});
const get = vi.fn(async (keys: string[]) => {
  const out: Record<string, unknown> = {};
  for (const key of keys) if (store.has(key)) out[key] = store.get(key);
  return out;
});
const request = vi.fn(async () => true);
const sendMessage = vi.fn(async () => ({ ok: true }));

function loadPage(): void {
  document.open();
  document.write(html);
  document.close();
}

function settings(overrides: Record<string, unknown> = {}): void {
  store.clear();
  set.mockClear();
  get.mockClear();
  request.mockClear();
  sendMessage.mockClear();
  store.set("apiKey", "sk-test");
  store.set("model", "deepseek-flash");
  store.set("baseUrl", "https://openrouter.ai/api/v1");
  store.set("privacyConsentVersion", 0);
  for (const [key, value] of Object.entries(overrides)) store.set(key, value);
}

async function importOptions(): Promise<void> {
  vi.resetModules();
  await import("../src/options/options");
  await vi.waitFor(() =>
    expect((document.getElementById("base") as HTMLInputElement).value).toBe(
      store.get("baseUrl"),
    ),
  );
}

beforeEach(() => {
  vi.stubGlobal("chrome", {
    storage: { local: { get, set } },
    permissions: { request },
    runtime: { sendMessage },
  });
  loadPage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("options privacy acknowledgment", () => {
  it("does not save or request host access when consent is unchecked", async () => {
    settings();
    await importOptions();

    const consent = document.getElementById("consent") as HTMLInputElement | null;
    expect(consent).not.toBeNull();
    expect(consent!.checked).toBe(false);

    document.getElementById("save")!.click();
    await vi.waitFor(() =>
      expect(document.getElementById("status")?.textContent).toContain("隐私"),
    );
    expect(set).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it("saves the key with the current consent version after checking the box", async () => {
    settings();
    await importOptions();

    const consent = document.getElementById("consent") as HTMLInputElement;
    consent.checked = true;
    document.getElementById("save")!.click();
    await vi.waitFor(() => expect(set).toHaveBeenCalled());

    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: "sk-test",
        baseUrl: "https://openrouter.ai/api/v1",
        privacyConsentVersion: 1,
      }),
    );
    expect(request).toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(document.getElementById("status")?.textContent).toBe("已保存"),
    );
  });

  it("shows the checkbox checked when the stored consent is current", async () => {
    settings({ privacyConsentVersion: 1 });
    await importOptions();

    expect((document.getElementById("consent") as HTMLInputElement).checked).toBe(true);
  });

  it("shows a stored remote HTTP endpoint and refuses to save it", async () => {
    settings({ baseUrl: "http://my-proxy/v1" });
    await importOptions();

    expect((document.getElementById("base") as HTMLInputElement).value).toBe("http://my-proxy/v1");
    await vi.waitFor(() =>
      expect(document.getElementById("status")?.textContent).toContain("HTTPS"),
    );

    (document.getElementById("consent") as HTMLInputElement).checked = true;
    document.getElementById("save")!.click();
    await vi.waitFor(() =>
      expect(document.getElementById("status")?.textContent).toContain("HTTPS"),
    );
    expect(set).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });
});
