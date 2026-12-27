import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("manifest localization", () => {
  it("declares zh_CN and localizes the name and description", () => {
    const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
    const messages = JSON.parse(readFileSync("_locales/zh_CN/messages.json", "utf8"));

    expect(manifest.default_locale).toBe("zh_CN");
    expect(manifest.name).toBe("__MSG_extensionName__");
    expect(manifest.description).toBe("__MSG_extensionDescription__");
    expect(messages.extensionName?.message).toBe("Nudge");
    expect(messages.extensionDescription?.message).toBe(
      "划词翻译解释，润色或帮我写后写回页面。",
    );
  });
});
