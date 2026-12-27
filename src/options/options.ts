import {
  DEFAULT_BASE_URL,
  getSettings,
  hasPrivacyConsent,
  normalizeModel,
  parseBaseUrl,
  PRIVACY_VERSION,
  saveSettings,
} from "../shared/settings";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

function status(text: string, kind: "" | "ok" | "err" = ""): void {
  const el = $("status");
  el.textContent = text;
  el.className = `status ${kind}`.trim();
}

function errorText(code: string | undefined): string {
  switch (code) {
    case "unauthorized":
      return "Key 或服务地址不对";
    case "rate_limit":
      return "请求太频繁";
    case "network":
      return "连不上服务";
    case "no_key":
      return "还没填 Key";
    case "no_consent":
      return "还没同意隐私说明";
    case "invalid_endpoint":
      return "服务地址无效";
    default:
      return "未知错误";
  }
}

/**
 * Any host other than DeepSeek lives in optional_host_permissions, so it has to
 * be granted from this click. Called first in the handler to keep the user
 * gesture; requesting an origin that is already granted resolves true at once.
 */
async function ensureHostAccess(baseUrl: string): Promise<boolean> {
  const origin = new URL(baseUrl).origin;
  if (origin === "https://api.deepseek.com") return true;
  return chrome.permissions.request({ origins: [`${origin}/*`] });
}

async function init(): Promise<void> {
  const settings = await getSettings();
  const baseInput = $<HTMLInputElement>("base");
  const keyInput = $<HTMLInputElement>("key");
  const modelInput = $<HTMLInputElement>("model");
  const consentInput = $<HTMLInputElement>("consent");
  baseInput.value = settings.baseUrl;
  keyInput.value = settings.apiKey;
  modelInput.value = settings.model;
  consentInput.checked = hasPrivacyConsent(settings);
  if (!parseBaseUrl(settings.baseUrl)) {
    status(
      "已保存的服务地址不再有效：需要 HTTPS（本机 localhost 可用 HTTP）。请修改后再保存。",
      "err",
    );
  }

  for (const preset of document.querySelectorAll<HTMLButtonElement>(".preset[data-base]")) {
    preset.addEventListener("click", () => {
      baseInput.value = preset.dataset.base ?? "";
      baseInput.focus();
    });
  }

  for (const preset of document.querySelectorAll<HTMLButtonElement>(".preset[data-model]")) {
    preset.addEventListener("click", () => {
      modelInput.value = preset.dataset.model ?? "";
      modelInput.focus();
    });
  }

  $("toggle").addEventListener("click", () => {
    keyInput.type = keyInput.type === "password" ? "text" : "password";
    $("toggle").textContent = keyInput.type === "password" ? "显示" : "隐藏";
  });

  /** Save what is on screen after checking the address and its permission. */
  async function saveFromForm(): Promise<boolean> {
    const raw = baseInput.value.trim();
    const baseUrl = raw ? parseBaseUrl(raw) : DEFAULT_BASE_URL;
    if (!baseUrl) {
      status("服务地址无效：需要 HTTPS（本机 localhost 可用 HTTP）", "err");
      return false;
    }
    if (!consentInput.checked) {
      status("请先阅读并勾选隐私说明", "err");
      return false;
    }
    if (!(await ensureHostAccess(baseUrl))) {
      status("没有拿到该地址的访问权限", "err");
      return false;
    }
    await saveSettings({
      apiKey: keyInput.value.trim(),
      model: normalizeModel(modelInput.value),
      baseUrl,
      privacyConsentVersion: PRIVACY_VERSION,
    });
    baseInput.value = baseUrl;
    modelInput.value = normalizeModel(modelInput.value);
    return true;
  }

  $("save").addEventListener("click", async () => {
    if (await saveFromForm()) status("已保存", "ok");
  });

  $("test").addEventListener("click", async () => {
    // Test what is on screen, not what was last saved.
    if (!(await saveFromForm())) return;
    status("测试中…");
    try {
      const res = (await chrome.runtime.sendMessage({ kind: "test_connection" })) as
        | { ok?: boolean; code?: string }
        | undefined;
      if (res?.ok) status("连接成功", "ok");
      else status(`连接失败：${errorText(res?.code)}`, "err");
    } catch {
      status("后台未就绪，重新加载扩展后再试", "err");
    }
  });
}

void init();
