import type { SurfaceWind } from "./winds/types";

export const MPH_TO_KTS = 0.868976;

/** Anything older than this means the station or the Pi has stopped reporting. */
export const SURFACE_STALE_MS = 2 * 60 * 1000;

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Read the Wind Board's /api/weather response (Ambient Weather field names). */
export function parseStation(raw: Record<string, unknown>): SurfaceWind | null {
  const speedMph = num(raw.windspeedmph);
  const observedAt = Date.parse(String(raw.received_at));
  if (speedMph === null || Number.isNaN(observedAt)) return null;
  return {
    speedMph,
    gustMph: num(raw.windgustmph),
    directionDeg: num(raw.winddir),
    observedAt,
  };
}
