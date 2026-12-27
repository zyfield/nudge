export type ErrorCopy = { title: string; detail: string; action?: "去设置" | "重试" };

/** User-facing copy for an error code; `null` means stay silent. */
export function errorCopy(code: string): ErrorCopy | null {
  switch (code) {
    case "aborted":
      return null;
    case "no_key":
      return { title: "还没填 API Key", detail: "去设置里填一个，再回来试。", action: "去设置" };
    case "no_consent":
      return {
        title: "还没同意隐私说明",
        detail: "去设置页阅读并勾选同意，再回来试。",
        action: "去设置",
      };
    case "invalid_endpoint":
      return {
        title: "服务地址无效",
        detail: "去设置里改成 HTTPS 地址（本机 localhost 可用 HTTP）。",
        action: "去设置",
      };
    case "unauthorized":
      return { title: "API Key 无效", detail: "去设置里检查一下 Key。", action: "去设置" };
    case "rate_limit":
      return { title: "请求太频繁", detail: "等几秒再试。", action: "重试" };
    case "server":
      return { title: "服务出错了", detail: "稍后再试一次。", action: "重试" };
    case "network":
      return { title: "连不上服务", detail: "检查网络后重试。", action: "重试" };
    case "empty":
      return { title: "这次没生成出来", detail: "再试一次。", action: "重试" };
    default:
      return { title: "出了点问题", detail: "再试一次。", action: "重试" };
  }
}
