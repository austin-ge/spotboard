import { fromVector, interpolate, toVector, type WindSample, type WindVector } from "./vector";
import type { DropzoneConfig, HeadingConfig, JumpRunResult, StrongWinds, WindLayer } from "./types";

const KTS_TO_MPH = 1.15078;
const FT_PER_MILE = 5280;

/** With two runs to pick from, keep the current one until its tailwind passes this */
const SWITCH_TAILWIND_KTS = 3;
/** Below this the canopy wind has no useful direction */
const LIGHT_WIND_KTS = 3;

function toSamples(layers: WindLayer[]): WindSample[] {
  return layers.map((l) => ({
    altitudeFt: l.altitudeFt,
    ...toVector(l.speedKts, l.directionDeg),
  }));
}

/** Average wind (knots) between two altitudes, sampled every ~250 ft. */
function averageWind(samples: WindSample[], lowFt: number, highFt: number): WindVector {
  const steps = Math.max(1, Math.round((highFt - lowFt) / 250));
  let u = 0;
  let v = 0;
  for (let i = 0; i < steps; i++) {
    const w = interpolate(samples, lowFt + ((i + 0.5) / steps) * (highFt - lowFt));
    u += w.u;
    v += w.v;
  }
  return { u: u / steps, v: v / steps };
}

/** Split a wind into headwind and wind from the right, for an aircraft on this heading. */
function relativeTo(wind: WindVector, headingDeg: number) {
  const h = (headingDeg * Math.PI) / 180;
  return {
    head: wind.u * Math.sin(h) + wind.v * Math.cos(h),
    fromRight: wind.u * Math.cos(h) - wind.v * Math.sin(h),
  };
}

/** True heading into the wind: average of 5,000-14,000 ft, with stronger winds counting for more. */
function headingIntoWind(layers: WindLayer[]): number {
  let u = 0;
  let v = 0;
  for (const l of layers) {
    if (l.altitudeFt < 5000 || l.altitudeFt > 14000) continue;
    const w = toVector(l.speedKts, l.directionDeg);
    u += w.u * l.speedKts;
    v += w.v * l.speedKts;
  }
  return fromVector({ u, v }).directionDeg;
}

/** Whole degrees, 1-360 (north is 360, as pilots say it) */
function compass(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360 || 360;
}

/** Magnetic GPS track for the pilot */
function resolveHeading(
  layers: WindLayer[],
  config: HeadingConfig,
  variationWestDeg: number,
  previousHeadingDeg?: number
): number {
  if (config.mode === "FIXED") return config.headingDeg;
  const intoWind = compass(headingIntoWind(layers) + variationWestDeg);
  if (config.mode === "AUTO") return intoWind;

  if (previousHeadingDeg !== undefined && config.headingsDeg.includes(previousHeadingDeg)) {
    const aloft = averageWind(toSamples(layers), 5000, 14000);
    const { head } = relativeTo(aloft, previousHeadingDeg - variationWestDeg);
    if (head >= -SWITCH_TAILWIND_KTS) return previousHeadingDeg;
  }
  const off = (h: number) => Math.abs(((h - intoWind + 540) % 360) - 180);
  const [a, b] = config.headingsDeg;
  return off(a) <= off(b) ? a : b;
}

/** True airspeed from the gauge reading, in a standard atmosphere. Thin air makes it faster. */
export function trueAirspeed(indicatedKts: number, altitudeMslFt: number): number {
  const densityRatio = (1 - 6.8756e-6 * altitudeMslFt) ** 4.2559;
  return indicatedKts / Math.sqrt(densityRatio);
}

/** `previousHeadingDeg` is the run in use, so a small forecast change doesn't flip it */
export function computeJumpRun(
  layers: WindLayer[],
  config: DropzoneConfig,
  previousHeadingDeg?: number
): JumpRunResult {
  const { profile, drift } = config;
  const samples = toSamples(layers);
  const headingDeg = resolveHeading(
    layers, config.heading, config.magneticVariationWestDeg, previousHeadingDeg);
  const headingTrueDeg = compass(headingDeg - config.magneticVariationWestDeg);

  // Hours spent in freefall, and under canopy down to the holding area
  const freefallHrs =
    (profile.exitAltitudeFt - profile.openingAltitudeFt) /
    FT_PER_MILE / drift.freefallTerminalVelocityMph;
  const canopyHrs =
    (profile.openingAltitudeFt - profile.holdingAreaAltitudeFt) /
    FT_PER_MILE / drift.canopyDescentRateMph;

  const freefall = relativeTo(
    averageWind(samples, profile.openingAltitudeFt, profile.exitAltitudeFt), headingTrueDeg);
  const canopy = relativeTo(
    averageWind(samples, profile.holdingAreaAltitudeFt, profile.openingAltitudeFt), headingTrueDeg);

  // Canopies fly into the wind, which gives back some of the drift. In light wind, assume along the run.
  const canopyWindKts = Math.hypot(canopy.head, canopy.fromRight);
  const light = canopyWindKts < LIGHT_WIND_KTS;
  const forwardMiles = drift.canopyForwardSpeedMph * canopyHrs;
  const forwardAlong = forwardMiles * (light ? 1 : canopy.head / canopyWindKts);
  const forwardAcross = forwardMiles * (light ? 0 : canopy.fromRight / canopyWindKts);

  const along =
    freefall.head * KTS_TO_MPH * freefallHrs +
    canopy.head * KTS_TO_MPH * canopyHrs - forwardAlong +
    drift.lightToDoorMiles + drift.airplaneDriftMiles;

  // The line moves toward where the wind comes from
  const across =
    freefall.fromRight * KTS_TO_MPH * freefallHrs +
    canopy.fromRight * KTS_TO_MPH * canopyHrs - forwardAcross;

  const limit = (miles: number) =>
    Math.round(Math.max(-drift.maxOffsetMiles, Math.min(drift.maxOffsetMiles, miles)) * 100) / 100;

  const exitWind = relativeTo(interpolate(samples, profile.exitAltitudeFt), headingTrueDeg);
  const airspeed = trueAirspeed(
    profile.jumpRunAirspeedKnots, profile.exitAltitudeFt + config.fieldElevationFt);
  // Holding a GPS track means crabbing into the crosswind, which uses up some airspeed
  const alongTrack = Math.sqrt(Math.max(0, airspeed ** 2 - exitWind.fromRight ** 2));
  const groundSpeedKts = Math.max(0, Math.round(alongTrack - exitWind.head));

  const table = config.separationTable;
  const row = table.find(([speed]) => groundSpeedKts >= speed) ?? table[table.length - 1];

  return {
    headingDeg,
    headingTrueDeg,
    headingMode: config.heading.mode,
    offsetMiles: limit(along),
    crossOffsetMiles: limit(across),
    groundSpeedKts,
    separationSeconds: row[1],
  };
}

export function findStrongWinds(
  layers: WindLayer[],
  jumpRun: JumpRunResult,
  config: DropzoneConfig
): StrongWinds | null {
  // Round exit altitude up to the next layer, so 13,500 ft includes the wind at 14,000
  const top = Math.ceil(config.profile.exitAltitudeFt / 1000) * 1000;
  const layer = layers
    .filter((l) => l.altitudeFt >= 10000 && l.altitudeFt <= top)
    .reduce<WindLayer | null>((max, l) => (!max || l.speedKts > max.speedKts ? l : max), null);
  if (!layer || layer.speedKts < config.strongUpperWindKts) return null;

  const wind = toVector(layer.speedKts, layer.directionDeg);
  return {
    layer,
    crosswindKts: Math.round(relativeTo(wind, jumpRun.headingTrueDeg).fromRight),
    intoWind:
      config.heading.mode === "AUTO" ? null : computeJumpRun(layers, { ...config, heading: { mode: "AUTO" } }),
  };
}
