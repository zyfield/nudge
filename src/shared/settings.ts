export type Settings = {
  apiKey: string;
  model: string;
  baseUrl: string;
  privacyConsentVersion: number;
};

export const DEFAULT_MODEL = "deepseek-flash";

export const DEFAULT_BASE_URL = "https://api.deepseek.com";

export const PRIVACY_VERSION = 1;

export const PRIVACY_POLICY_URL =
  "https://github.com/zyfield/nudge/blob/main/PRIVACY.md";

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  model: DEFAULT_MODEL,
  baseUrl: DEFAULT_BASE_URL,
  privacyConsentVersion: 0,
};

/**
 * Accepts what people paste into the field: bare host, trailing slash, or the
 * full `/chat/completions` URL. Returns a canonical base URL, or null when the
 * input is not an HTTPS URL or a loopback HTTP URL.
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
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1")
    )
  ) {
    return null;
  }
  if (!url.hostname) return null;
  url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/i, "");
  url.search = "";
  url.hash = "";
  // Origin-only URLs serialize with a trailing slash; drop it so callers can
  // always join with "/chat/completions".
  return url.toString().replace(/\/+$/, "");
}

export function hasPrivacyConsent(
  settings: Pick<Settings, "privacyConsentVersion">,
): boolean {
  return settings.privacyConsentVersion >= PRIVACY_VERSION;
}

/** Model ids are provider-defined; keep any non-empty value and trim it. */
export function normalizeModel(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_MODEL;
  const model = value.trim();
  return model ? model.slice(0, 100) : DEFAULT_MODEL;
}

export async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get([
    "apiKey",
    "model",
    "baseUrl",
    "privacyConsentVersion",
  ]);
  const consent = stored.privacyConsentVersion;
  const storedBase = typeof stored.baseUrl === "string" ? stored.baseUrl.trim() : "";
  return {
    apiKey: typeof stored.apiKey === "string" ? stored.apiKey : DEFAULT_SETTINGS.apiKey,
    model: normalizeModel(stored.model),
    baseUrl: storedBase ? (parseBaseUrl(storedBase) ?? storedBase) : DEFAULT_BASE_URL,
    privacyConsentVersion:
      typeof consent === "number" && Number.isFinite(consent) && consent >= 0
        ? consent
        : DEFAULT_SETTINGS.privacyConsentVersion,
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set(next);
}
