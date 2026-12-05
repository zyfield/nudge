import { describe, expect, it } from "vitest";
import { canReplace } from "../src/content/card-state";

describe("canReplace", () => {
  it("allows the happy path", () => {
    expect(canReplace({ crossBlock: false, chars: 100, finish: "stop" })).toBe(true);
  });

  it("refuses a selection that crosses blocks", () => {
    expect(canReplace({ crossBlock: true, chars: 100, finish: "stop" })).toBe(false);
  });

  it("refuses a selection over the character cap", () => {
    expect(canReplace({ crossBlock: false, chars: 2500, finish: "stop" })).toBe(false);
  });

  it("refuses a truncated answer", () => {
    expect(canReplace({ crossBlock: false, chars: 100, finish: "length" })).toBe(false);
  });

  it("refuses while nothing has finished", () => {
    expect(canReplace({ crossBlock: false, chars: 100 })).toBe(false);
  });
});
