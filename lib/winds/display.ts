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
