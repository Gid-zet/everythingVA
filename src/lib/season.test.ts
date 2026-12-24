import { describe, expect, it } from "vitest";
import { FESTIVE_SCRIPT, isChristmasSeason } from "./season";

/** Runs the pre-paint script on a given day and says whether it turned the look on. */
function scriptTurnsOn(date: Date, saved: string | null) {
  let on = false;
  class FixedDate extends Date {
    constructor() {
      super(date.getTime());
    }
  }
  new Function("Date", "localStorage", "document", FESTIVE_SCRIPT)(
    FixedDate,
    { getItem: () => saved },
    { documentElement: { classList: { add: () => (on = true) } } },
  );
  return on;
}

describe("Christmas season", () => {
  it.each([
    [new Date(2026, 10, 30, 23, 59), false],
    [new Date(2026, 11, 1), true],
    [new Date(2026, 11, 25), true],
    [new Date(2027, 0, 6, 23, 59), true],
    [new Date(2027, 0, 7), false],
    [new Date(2027, 6, 1), false],
  ])("%s → %s", (date, expected) => {
    expect(isChristmasSeason(date)).toBe(expected);
    expect(scriptTurnsOn(date, null)).toBe(expected);
  });

  it("stays off for someone who turned it off", () => {
    expect(scriptTurnsOn(new Date(2026, 11, 25), "off")).toBe(false);
  });
});
