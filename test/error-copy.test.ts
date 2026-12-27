import { describe, expect, it } from "vitest";
import { errorCopy } from "../src/content/error-copy";

describe("errorCopy", () => {
  it("points a missing key at the options page", () => {
    expect(errorCopy("no_key")).toMatchObject({ action: "去设置" });
    expect(errorCopy("no_key")?.title).toContain("API Key");
  });

  it("points a missing privacy acknowledgment at the options page", () => {
    expect(errorCopy("no_consent")).toMatchObject({ action: "去设置" });
    expect(errorCopy("no_consent")?.title).toContain("隐私");
  });

  it("points an invalid saved endpoint at the options page", () => {
    expect(errorCopy("invalid_endpoint")).toMatchObject({ action: "去设置" });
    expect(errorCopy("invalid_endpoint")?.title).toContain("地址");
  });

  it("points an invalid key at the options page", () => {
    expect(errorCopy("unauthorized")).toMatchObject({ action: "去设置" });
  });

  it("offers a retry for rate limits and network failures", () => {
    expect(errorCopy("rate_limit")).toMatchObject({ action: "重试" });
    expect(errorCopy("network")?.action).toBe("重试");
    expect(errorCopy("server")?.action).toBe("重试");
  });

  it("stays silent when the user cancelled", () => {
    expect(errorCopy("aborted")).toBeNull();
  });
});
