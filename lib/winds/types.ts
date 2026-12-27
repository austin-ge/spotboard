export interface WindLayer {
  /** Feet above the ground */
  altitudeFt: number;
  speedKts: number;
  /** Direction the wind is coming FROM, degrees true */
  directionDeg: number;
}

export interface JumpProfile {
  exitAltitudeFt: number;
  openingAltitudeFt: number;
  holdingAreaAltitudeFt: number;
  /** Indicated airspeed: what the pilot reads on the gauge */
  jumpRunAirspeedKnots: number;
}

/** GPS tracks over the ground, degrees magnetic */
export type HeadingConfig =
  | { mode: "AUTO" }
  | { mode: "FIXED"; headingDeg: number }
  | { mode: "RUNWAY"; headingsDeg: [number, number] };

export interface DriftParams {
  canopyForwardSpeedMph: number;
  canopyDescentRateMph: number;
  freefallTerminalVelocityMph: number;
  lightToDoorMiles: number;
  airplaneDriftMiles: number;
  maxOffsetMiles: number;
  jumpRunLengthMiles: number;
}

export interface DropzoneConfig {
  fieldElevationFt: number;
  /** Degrees added to a true heading to get a magnetic one (positive = west variation) */
  magneticVariationWestDeg: number;
  profile: JumpProfile;
  heading: HeadingConfig;
  strongUpperWindKts: number;
  drift: DriftParams;
  separationTable: [number, number][];
}

export interface JumpRunResult {
  /** Track over the ground, degrees magnetic: what the pilot flies on the GPS */
  headingDeg: number;
  /** The same track, degrees true: for drawing on the map */
  headingTrueDeg: number;
  headingMode: HeadingConfig["mode"];
  /** Green light distance from the DZ along the heading; positive = past the DZ (upwind) */
  offsetMiles: number;
  /** How far the line sits to the side of the DZ; positive = right of it, facing the heading */
  crossOffsetMiles: number;
  groundSpeedKts: number;
  separationSeconds: number;
}

/** Shown when the upper winds are strong, so the manager can decide which way to run */
export interface StrongWinds {
  /** The strongest wind from 10,000 ft to exit altitude */
  layer: WindLayer;
  /** Across the planned run at that altitude; positive = from the right */
  crosswindKts: number;
  /** The run into the wind, when the planned one is a set track */
  intoWind: JumpRunResult | null;
}

export interface WindsData {
  layers: WindLayer[];
  /** Worked out once per forecast, so every screen shows the same run */
  jumpRun: JumpRunResult;
  strongWinds: StrongWinds | null;
  /** unix ms */
  fetchedAt: number;
}

/** Live reading from the weather station at the DZ */
export interface SurfaceWind {
  speedMph: number;
  gustMph: number | null;
  directionDeg: number | null;
  /** unix ms */
  observedAt: number;
}
