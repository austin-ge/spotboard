import { fromVector, interpolate, toVector, type WindSample, type WindVector } from "./vector";
import type { DropzoneConfig, HeadingConfig, JumpRunResult, WindLayer } from "./types";

const KTS_TO_MPH = 1.15078;
const FT_PER_MILE = 5280;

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

/** Heading into the wind: average of 5,000-14,000 ft, with stronger winds counting for more. */
function headingIntoWind(layers: WindLayer[]): number {
  let u = 0;
  let v = 0;
  for (const l of layers) {
    if (l.altitudeFt < 5000 || l.altitudeFt > 14000) continue;
    const w = toVector(l.speedKts, l.directionDeg);
    u += w.u * l.speedKts;
    v += w.v * l.speedKts;
  }
  return Math.round(fromVector({ u, v }).directionDeg) % 360;
}

function resolveHeading(layers: WindLayer[], config: HeadingConfig): number {
  if (config.mode === "FIXED") return config.headingDeg;
  const intoWind = headingIntoWind(layers);
  if (config.mode === "AUTO") return intoWind;
  const off = (h: number) => Math.abs(((h - intoWind + 540) % 360) - 180);
  const [a, b] = config.headingsDeg;
  return off(a) <= off(b) ? a : b;
}

export function computeJumpRun(layers: WindLayer[], config: DropzoneConfig): JumpRunResult {
  const { profile, drift } = config;
  const samples = toSamples(layers);
  const headingDeg = resolveHeading(layers, config.heading);

  // Hours spent in freefall, and under canopy down to the holding area
  const freefallHrs =
    (profile.exitAltitudeFt - profile.openingAltitudeFt) /
    FT_PER_MILE / drift.freefallTerminalVelocityMph;
  const canopyHrs =
    (profile.openingAltitudeFt - profile.holdingAreaAltitudeFt) /
    FT_PER_MILE / drift.canopyDescentRateMph;

  const freefall = relativeTo(
    averageWind(samples, profile.openingAltitudeFt, profile.exitAltitudeFt), headingDeg);
  const canopy = relativeTo(
    averageWind(samples, profile.holdingAreaAltitudeFt, profile.openingAltitudeFt), headingDeg);

  // Along the run, the canopy flies into the wind and gives back some of the drift
  const along =
    freefall.head * KTS_TO_MPH * freefallHrs +
    (canopy.head * KTS_TO_MPH - drift.canopyForwardSpeedMph) * canopyHrs +
    drift.lightToDoorMiles + drift.airplaneDriftMiles;

  // Across the run, jumpers just drift, so the line moves toward where the wind comes from
  const across =
    freefall.fromRight * KTS_TO_MPH * freefallHrs +
    canopy.fromRight * KTS_TO_MPH * canopyHrs;

  const limit = (miles: number) =>
    Math.round(Math.max(-drift.maxOffsetMiles, Math.min(drift.maxOffsetMiles, miles)) * 100) / 100;

  const headwind = relativeTo(interpolate(samples, 12000), headingDeg).head;
  const groundSpeedKts = Math.max(0, Math.round(profile.jumpRunAirspeedKnots - headwind));

  const table = config.separationTable;
  const row = table.find(([speed]) => groundSpeedKts >= speed) ?? table[table.length - 1];

  return {
    headingDeg,
    headingMode: config.heading.mode,
    offsetMiles: limit(along),
    crossOffsetMiles: limit(across),
    groundSpeedKts,
    separationSeconds: row[1],
  };
}
