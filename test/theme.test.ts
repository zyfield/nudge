import { describe, expect, it } from "vitest";
import { themeFor } from "../src/content/ui/theme";

describe("themeFor", () => {
  it("treats white as light", () => {
    expect(themeFor("#ffffff")).toBe("light");
    expect(themeFor("rgb(255, 255, 255)")).toBe("light");
  });

  it("treats a dark page as dark", () => {
    expect(themeFor("rgb(18, 18, 19)")).toBe("dark");
    expect(themeFor("#111111")).toBe("dark");
  });

  it("falls back to light when the colour cannot be parsed", () => {
    expect(themeFor("transparent")).toBe("light");
    expect(themeFor("")).toBe("light");
    expect(themeFor("rgba(0,0,0,0)")).toBe("light");
  });
});
