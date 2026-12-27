export interface AircraftPosition {
  /** ICAO 24-bit hex code (lowercase) */
  hex: string;
  /** From our own config, not ADS-B */
  tailNumber?: string;
  lat: number;
  lon: number;
  /** Barometric altitude, feet above sea level */
  altitudeFt: number | null;
  groundSpeedKts: number | null;
  trackDeg: number | null;
  verticalRateFpm: number | null;
  isJumpPlane: boolean;
  onJumpRun: boolean;
}

export interface JumpRunSpeed {
  tailNumber: string;
  actualKts: number;
  predictedKts: number;
  /** unix ms */
  at: number;
}

/** Response from /api/aircraft */
export interface AircraftData {
  aircraft: AircraftPosition[];
  /** The latest real jump run we saw, to compare with the prediction */
  lastJumpRun: JumpRunSpeed | null;
}

/** The parts of readsb's aircraft.json we use */
export interface ReadsbResponse {
  /** When readsb wrote this, unix seconds */
  now: number;
  aircraft: {
    hex: string;
    lat?: number;
    lon?: number;
    alt_baro?: number | "ground";
    gs?: number;
    track?: number;
    baro_rate?: number;
    /** Seconds since the position was last updated */
    seen_pos?: number;
  }[];
}
