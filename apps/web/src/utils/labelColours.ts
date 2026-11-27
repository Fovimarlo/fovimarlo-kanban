import type { Colour } from "@kan/shared/constants";
import { colours } from "@kan/shared/constants";

export const resolveLabelColour = (
  colourCode: string | null | undefined,
): Colour => {
  const defaultColour = colours[0];

  if (!defaultColour) throw new Error("Label colour palette is empty");
  if (!colourCode) return defaultColour;

  return (
    colours.find((colour) => colour.code === colourCode) ?? {
      name: colourCode,
      code: colourCode,
    }
  );
};

/** Converts a hex colour ("#abc" or "#aabbcc") to rgba with the given alpha. */
export const withAlpha = (hex: string, alpha: number): string => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return hex;
  const digits =
    match[1].length === 3
      ? match[1]
          .split("")
          .map((d) => d + d)
          .join("")
      : match[1];
  const r = parseInt(digits.slice(0, 2), 16);
  const g = parseInt(digits.slice(2, 4), 16);
  const b = parseInt(digits.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
