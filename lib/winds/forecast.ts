import { CONFIG, DZ } from "@/lib/config";
import { computeJumpRun, findStrongWinds } from "./jumprun";
import { fromVector, interpolate, toVector, type WindSample } from "./vector";
import type { WindLayer, WindsData } from "./types";

const PRESSURE_LEVELS = [
  1000, 975, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500,
] as const;

const TOP_ALTITUDE_FT = 14000;
const FT_PER_M = 3.28084;
const CACHE_MS = 15 * 60 * 1000;

const HOURLY_FIELDS = [
  "wind_speed_10m",
  "wind_direction_10m",
  ...PRESSURE_LEVELS.flatMap((p) => [
    `wind_speed_${p}hPa`,
    `wind_direction_${p}hPa`,
    `geopotential_height_${p}hPa`,
  ]),
];

const FORECAST_URL =
  "https://api.open-meteo.com/v1/gfs?" +
  new URLSearchParams({
    latitude: String(DZ.lat),
    longitude: String(DZ.lon),
    hourly: HOURLY_FIELDS.join(","),
    forecast_hours: "3",
    wind_speed_unit: "kn",
    timeformat: "unixtime",
  });

export interface ForecastResponse {
  hourly: { time: number[] } & Record<string, (number | null)[] | undefined>;
}

/**
 * Turn the forecast hour nearest `now` into winds every 1,000 ft above the ground.
 * Throws rather than guessing if the forecast doesn't cover the whole jump:
 * a gap must never be shown as calm wind.
 */
export function parseForecast(
  { hourly }: ForecastResponse,
  fieldElevationFt: number,
  now = Date.now()
): WindLayer[] {
  const distance = (t: number) => Math.abs(t * 1000 - now);
  const hour = hourly.time.reduce(
    (best, t, i) => (distance(t) < distance(hourly.time[best]) ? i : best),
    0
  );
  const at = (field: string) => hourly[field]?.[hour] ?? null;

  const samples: WindSample[] = [];
  const add = (altitudeFt: number, speed: number | null, dir: number | null) => {
    if (speed === null || dir === null) return;
    samples.push({ altitudeFt, ...toVector(speed, dir) });
  };

  const tenMetersFt = 10 * FT_PER_M;
  add(tenMetersFt, at("wind_speed_10m"), at("wind_direction_10m"));
  if (samples.length === 0) throw new Error("Forecast has no surface wind");

  for (const p of PRESSURE_LEVELS) {
    const heightM = at(`geopotential_height_${p}hPa`);
    if (heightM === null) continue;
    const altitudeFt = heightM * FT_PER_M - fieldElevationFt;
    if (altitudeFt <= tenMetersFt) continue; // below or at the ground
    add(altitudeFt, at(`wind_speed_${p}hPa`), at(`wind_direction_${p}hPa`));
  }
  samples.sort((a, b) => a.altitudeFt - b.altitudeFt);

  const highest = samples[samples.length - 1].altitudeFt;
  const biggestGap = Math.max(
    ...samples.slice(1).map((s, i) => s.altitudeFt - samples[i].altitudeFt)
  );
  if (highest < TOP_ALTITUDE_FT || biggestGap > 6000) {
    throw new Error("Forecast is missing winds aloft");
  }

  const layers: WindLayer[] = [];
  for (let altitudeFt = 0; altitudeFt <= TOP_ALTITUDE_FT; altitudeFt += 1000) {
    const { speed, directionDeg } = fromVector(interpolate(samples, altitudeFt));
    layers.push({
      altitudeFt,
      speedKts: Math.round(speed),
      directionDeg: Math.round(directionDeg) % 360,
    });
  }
  return layers;
}

let cached: WindsData | null = null;

/** The last forecast fetched, without waiting for a new one; null if none in the past 2 hours. */
export function recentWinds(): WindsData | null {
  return cached && Date.now() - cached.fetchedAt < 2 * 60 * 60 * 1000 ? cached : null;
}

/** Current winds aloft over the DZ, fetched at most every 15 minutes. */
export async function getWinds(): Promise<WindsData> {
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached;

  const res = await fetch(FORECAST_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`);

  const layers = parseForecast(await res.json(), DZ.fieldElevationFt);
  const jumpRun = computeJumpRun(layers, CONFIG, recentWinds()?.jumpRun.headingDeg);
  cached = {
    layers,
    jumpRun,
    strongWinds: findStrongWinds(layers, jumpRun, CONFIG),
    fetchedAt: Date.now(),
  };
  return cached;
}
