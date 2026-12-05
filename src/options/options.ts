import { getSettings, saveSettings, type ModelId } from "../shared/settings";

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
      return "Key 无效";
    case "rate_limit":
      return "请求太频繁";
    case "network":
      return "连不上 DeepSeek";
    case "no_key":
      return "还没填 Key";
    default:
      return "未知错误";
  }
}

async function init(): Promise<void> {
  const settings = await getSettings();
  const keyInput = $<HTMLInputElement>("key");
  const modelSelect = $<HTMLSelectElement>("model");
  keyInput.value = settings.apiKey;
  modelSelect.value = settings.model;

  $("toggle").addEventListener("click", () => {
    keyInput.type = keyInput.type === "password" ? "text" : "password";
    $("toggle").textContent = keyInput.type === "password" ? "显示" : "隐藏";
  });

  $("save").addEventListener("click", async () => {
    await saveSettings({ apiKey: keyInput.value.trim(), model: modelSelect.value as ModelId });
    status("已保存", "ok");
  });

  $("test").addEventListener("click", async () => {
    // Test what is on screen, not what was last saved.
    await saveSettings({ apiKey: keyInput.value.trim(), model: modelSelect.value as ModelId });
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
