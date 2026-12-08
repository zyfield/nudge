export type Settings = { apiKey: string; model: string; baseUrl: string };

export const DEFAULT_MODEL = "deepseek-flash";

export const DEFAULT_BASE_URL = "https://api.deepseek.com";

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  model: DEFAULT_MODEL,
  baseUrl: DEFAULT_BASE_URL,
};

/**
 * Accepts what people paste into the field: bare host, trailing slash, or the
 * full `/chat/completions` URL. Returns a canonical base URL, or null when the
 * input is not an http(s) URL.
 */
export function parseBaseUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname) return null;
  url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/i, "");
  url.search = "";
  url.hash = "";
  // Origin-only URLs serialize with a trailing slash; drop it so callers can
  // always join with "/chat/completions".
  return url.toString().replace(/\/+$/, "");
}

/** Model ids are provider-defined; keep any non-empty value and trim it. */
export function normalizeModel(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_MODEL;
  const model = value.trim();
  return model ? model.slice(0, 100) : DEFAULT_MODEL;
}

export async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(["apiKey", "model", "baseUrl"]);
  return {
    apiKey: typeof stored.apiKey === "string" ? stored.apiKey : DEFAULT_SETTINGS.apiKey,
    model: normalizeModel(stored.model),
    baseUrl:
      typeof stored.baseUrl === "string"
        ? (parseBaseUrl(stored.baseUrl) ?? DEFAULT_BASE_URL)
        : DEFAULT_BASE_URL,
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set(next);
}
