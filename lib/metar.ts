export interface Metar {
  station: string;
  /** Degrees true; null when variable, calm or not reported */
  windDirectionDeg: number | null;
  windVariable: boolean;
  windKts: number | null;
  gustKts: number | null;
  /** Statute miles as reported, e.g. "10+" */
  visibility: string | null;
  /** Lowest broken or overcast layer, feet above ground; null when there is no ceiling */
  ceilingFt: number | null;
  /** Plain words for the clouds, e.g. "Clear" or "Ceiling 2,500 ft" */
  sky: string | null;
  tempC: number | null;
  flightCategory: string | null;
  raw: string;
  /** unix ms */
  observedAt: number;
}

/** Airports report hourly, so anything older than this has missed a report. */
export const METAR_OLD_MS = 90 * 60 * 1000;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function describeSky(cover: unknown, clouds: { cover: string; base: number | null }[], ceilingFt: number | null) {
  if (ceilingFt !== null) return `Ceiling ${ceilingFt.toLocaleString("en-US")} ft`;
  const lowest = clouds.find((c) => c.base !== null);
  if (lowest) {
    const amount = lowest.cover === "FEW" ? "Few" : "Scattered";
    return `${amount} ${lowest.base!.toLocaleString("en-US")} ft`;
  }
  return ["CLR", "SKC", "CAVOK", "NSC"].includes(String(cover)) ? "Clear" : null;
}

/** One report from aviationweather.gov's METAR API */
export function parseMetar(raw: Record<string, unknown>): Metar | null {
  const obsTime = num(raw.obsTime);
  if (typeof raw.icaoId !== "string" || obsTime === null) return null;

  const clouds = Array.isArray(raw.clouds)
    ? raw.clouds.map((c) => ({ cover: String(c?.cover), base: num(c?.base) }))
    : [];
  // OVX: sky hidden by fog, where the vertical visibility acts as the ceiling
  const ceilings = clouds
    .filter((c) => ["BKN", "OVC", "OVX"].includes(c.cover))
    .map((c) => c.base ?? (c.cover === "OVX" && num(raw.vertVis) !== null ? num(raw.vertVis)! * 100 : null))
    .filter((base) => base !== null);
  const ceilingFt = ceilings.length ? Math.min(...ceilings) : null;
  const windKts = num(raw.wspd);

  return {
    station: raw.icaoId,
    windDirectionDeg: windKts ? num(raw.wdir) : null,
    windVariable: raw.wdir === "VRB",
    windKts,
    gustKts: num(raw.wgst),
    visibility: raw.visib === null || raw.visib === undefined || raw.visib === "" ? null : String(raw.visib),
    ceilingFt,
    sky: describeSky(raw.cover, clouds, ceilingFt),
    tempC: num(raw.temp),
    flightCategory: typeof raw.fltCat === "string" ? raw.fltCat : null,
    raw: String(raw.rawOb ?? ""),
    observedAt: obsTime * 1000,
  };
}
