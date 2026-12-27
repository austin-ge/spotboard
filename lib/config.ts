import type { DropzoneConfig } from "./winds/types";

/**
 * All Skydive Midwest settings live here. Edit, commit and push to change them.
 */

export interface MapZone {
  label: string;
  color: string;
  /** Outline as [longitude, latitude] points. Draw one at geojson.io and paste its coordinates. */
  outline: [number, number][];
}

export const DZ = {
  name: "Skydive Midwest",
  slug: "skydive-midwest",
  lat: 42.70315,
  lon: -87.95864,
  /** Forecast heights are above sea level; everything on the board is above the ground. */
  fieldElevationFt: 788,
  mapStyle: "mapbox://styles/mapbox/satellite-v9",
};

/** Tail numbers of our jump planes, e.g. ["N12345"]. These are highlighted on the map. */
export const JUMP_PLANES: string[] = ["N692DA", "N693DA", "N694DA", "N698DA"];

/** Airports whose weather reports (METARs) are shown */
export const METAR_STATIONS = [
  { id: "KENW", name: "Kenosha" },
  { id: "KRAC", name: "Racine" },
];

export const MAP_ZONES: MapZone[] = [
  {
    label: "A",
    color: "#3b82f6",
    outline: [
      [-87.963387, 42.703163],
      [-87.963355, 42.702909],
      [-87.958618, 42.703567],
      [-87.958722, 42.703971],
      [-87.958796, 42.703958],
      [-87.958829, 42.704073],
      [-87.963373, 42.703206],
      [-87.963387, 42.703163],
    ],
  },
  {
    label: "B",
    color: "#ef4444",
    outline: [
      [-87.956891, 42.702409],
      [-87.956870, 42.703260],
      [-87.963178, 42.702456],
      [-87.956891, 42.702409],
    ],
  },
];

/** All altitudes are feet above the ground. */
export const CONFIG: DropzoneConfig = {
  fieldElevationFt: DZ.fieldElevationFt,
  // World Magnetic Model 2025 for the DZ, end of 2026. Changes by well under a degree in 5 years.
  magneticVariationWestDeg: 4,
  profile: {
    exitAltitudeFt: 13500,
    openingAltitudeFt: 4000,
    holdingAreaAltitudeFt: 2500,
    jumpRunAirspeedKnots: 90, // on the gauge
  },
  // Headings are GPS tracks, magnetic. Into the wind: { mode: "AUTO" }
  // Always the same: { mode: "FIXED", headingDeg: 280 }
  // Whichever of two is more into the wind: { mode: "RUNWAY", headingsDeg: [80, 260] }
  heading: { mode: "RUNWAY", headingsDeg: [80, 260] },
  // Show a notice when any wind from 10,000 ft to exit altitude reaches this
  strongUpperWindKts: 35,
  drift: {
    canopyForwardSpeedMph: 25,
    canopyDescentRateMph: 15,
    freefallTerminalVelocityMph: 120,
    lightToDoorMiles: 0.1,
    airplaneDriftMiles: 0,
    maxOffsetMiles: 10,
    jumpRunLengthMiles: 0.8,
  },
  // [ground speed in knots, seconds between groups], fastest first
  separationTable: [
    [100, 6],
    [90, 7],
    [80, 8],
    [70, 10],
    [60, 12],
    [50, 15],
    [40, 18],
    [30, 22],
    [20, 30],
  ],
};
