import { describe, expect, it } from "vitest";

import {
  BULLET,
  continueBulletList,
  formatDuration,
  fromDateKey,
  getMonthGrid,
  parseDuration,
  toBulletItems,
  toDateKey,
} from "./utils";

describe("parseDuration", () => {
  it("returns null for empty input", () => {
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("   ")).toBeNull();
  });

  it("parses hours and minutes in different notations", () => {
    expect(parseDuration("1:30")).toBe(90);
    expect(parseDuration("1.5")).toBe(90);
    expect(parseDuration("1,5")).toBe(90);
    expect(parseDuration("2h")).toBe(120);
    expect(parseDuration("1h 30m")).toBe(90);
    expect(parseDuration("1h30m")).toBe(90);
    expect(parseDuration("45m")).toBe(45);
    expect(parseDuration("2 saat")).toBe(120);
    expect(parseDuration("30 dk")).toBe(30);
  });

  it("reads small bare numbers as hours and larger ones as minutes", () => {
    expect(parseDuration("8")).toBe(480);
    expect(parseDuration("45")).toBe(45);
  });

  it("rejects invalid or out-of-range values", () => {
    expect(parseDuration("abc")).toBeUndefined();
    expect(parseDuration("1:75")).toBeUndefined();
    expect(parseDuration("25h")).toBeUndefined();
    expect(parseDuration("0")).toBeUndefined();
  });
});

describe("formatDuration", () => {
  it("formats minutes", () => {
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(120)).toBe("2h");
    expect(formatDuration(90)).toBe("1h 30m");
  });
});

describe("date keys", () => {
  it("round-trips local dates", () => {
    const date = new Date(2026, 10, 16);
    expect(toDateKey(date)).toBe("2026-11-16");
    expect(toDateKey(fromDateKey("2026-01-05"))).toBe("2026-01-05");
  });
});

describe("toBulletItems", () => {
  it("splits lines and strips list markers", () => {
    expect(
      toBulletItems(
        "• Toplantı\n- Logo revizyonu\n\n* Mail\n2. Fatura\nDüz satır",
      ),
    ).toEqual(["Toplantı", "Logo revizyonu", "Mail", "Fatura", "Düz satır"]);
  });

  it("keeps a single line as one item", () => {
    expect(toBulletItems("Worked on the launch")).toEqual([
      "Worked on the launch",
    ]);
    expect(toBulletItems("  \n ")).toEqual([]);
  });
});

describe("continueBulletList", () => {
  it("adds a bullet after a filled bullet line", () => {
    const value = `${BULLET}Toplantı`;
    expect(continueBulletList(value, value.length)).toEqual({
      value: `${BULLET}Toplantı\n${BULLET}`,
      cursor: value.length + 1 + BULLET.length,
    });
  });

  it("removes an empty bullet instead of adding another", () => {
    const value = `${BULLET}A\n${BULLET}`;
    expect(continueBulletList(value, value.length)).toEqual({
      value: `${BULLET}A\n`,
      cursor: `${BULLET}A\n`.length,
    });
  });

  it("ignores lines that are not bullets", () => {
    expect(continueBulletList("plain", 5)).toBeNull();
  });
});

describe("getMonthGrid", () => {
  it("covers whole weeks starting on Monday", () => {
    // November 2026 starts on a Sunday and ends on a Monday
    const grid = getMonthGrid(new Date(2026, 10, 15), 1);
    expect(grid.from).toBe("2026-10-26");
    expect(grid.to).toBe("2026-12-06");
    expect(grid.days).toHaveLength(42);
  });

  it("covers whole weeks starting on Sunday", () => {
    const grid = getMonthGrid(new Date(2026, 1, 10), 0);
    // February 2026: Sunday 1st to Saturday 28th
    expect(grid.from).toBe("2026-02-01");
    expect(grid.to).toBe("2026-02-28");
    expect(grid.days).toHaveLength(28);
  });
});
