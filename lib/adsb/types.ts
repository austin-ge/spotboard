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
}

/** Response from /api/aircraft */
export interface AircraftData {
  aircraft: AircraftPosition[];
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
