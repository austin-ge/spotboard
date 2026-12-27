import type { JumpRunResult } from "./types";

/** Color for wind speed, tuned for the dark panel */
export function windColor(speedKts: number): string {
  if (speedKts < 5) return "#94a3b8";
  if (speedKts < 15) return "#34d399";
  if (speedKts <= 25) return "#fbbf24";
  return "#f87171";
}

export function cardinal(deg: number): string {
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
}

/** Where the green light is, in words, as rounded values with their labels */
export function describeOffset({ offsetMiles, crossOffsetMiles }: JumpRunResult) {
  const part = (miles: number, positive: string, negative: string, zero: string) => {
    const value = Math.abs(miles).toFixed(1);
    return { value: `${value} mi`, label: value === "0.0" ? zero : miles > 0 ? positive : negative };
  };
  return {
    along: part(offsetMiles, "light past DZ", "light before DZ", "light even with DZ"),
    across: part(crossOffsetMiles, "right of DZ", "left of DZ", "over the DZ"),
  };
}
