import { describe, expect, it } from "vitest";

import { colours } from "@kan/shared/constants";

import { resolveLabelColour, withAlpha } from "./labelColours";

describe("resolveLabelColour", () => {
  it("returns the matching palette colour", () => {
    expect(resolveLabelColour(colours[1]?.code)).toEqual(colours[1]);
  });

  it("preserves a custom colour", () => {
    expect(resolveLabelColour("#4bce97")).toEqual({
      name: "#4bce97",
      code: "#4bce97",
    });
  });

  it("uses the default colour when no colour is stored", () => {
    expect(resolveLabelColour(null)).toEqual(colours[0]);
    expect(resolveLabelColour(undefined)).toEqual(colours[0]);
  });
});

describe("withAlpha", () => {
  it("converts 6 and 3 digit hex colours", () => {
    expect(withAlpha("#3730a3", 0.5)).toBe("rgba(55, 48, 163, 0.5)");
    expect(withAlpha("#fff", 0.2)).toBe("rgba(255, 255, 255, 0.2)");
  });

  it("returns non-hex input unchanged", () => {
    expect(withAlpha("red", 0.5)).toBe("red");
  });
});
