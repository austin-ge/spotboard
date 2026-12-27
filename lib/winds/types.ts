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
  jumpRunAirspeedKnots: number;
}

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
  profile: JumpProfile;
  heading: HeadingConfig;
  drift: DriftParams;
  separationTable: [number, number][];
}

export interface JumpRunResult {
  /** Aircraft heading, degrees true */
  headingDeg: number;
  headingMode: HeadingConfig["mode"];
  /** Green light distance from the DZ along the heading; positive = past the DZ (upwind) */
  offsetMiles: number;
  /** How far the line sits to the side of the DZ; positive = right of it, facing the heading */
  crossOffsetMiles: number;
  groundSpeedKts: number;
  separationSeconds: number;
}

export interface WindsData {
  layers: WindLayer[];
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
