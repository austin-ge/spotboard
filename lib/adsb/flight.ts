import type { DropzoneConfig, JumpRunResult } from "@/lib/winds/types";
import type { AircraftPosition } from "./types";

const LEVEL_FPM = 300;

/** Feet above the field. ADS-B altitude is pressure altitude, so this can be a few hundred feet out. */
function heightAboveField(ac: AircraftPosition, config: DropzoneConfig): number | null {
  return ac.altitudeFt === null ? null : ac.altitudeFt - config.fieldElevationFt;
}

/** At exit altitude, level, near the DZ and pointed along the planned jump run */
export function isOnJumpRun(
  ac: AircraftPosition,
  milesFromDz: number,
  jumpRun: JumpRunResult,
  config: DropzoneConfig
): boolean {
  const height = heightAboveField(ac, config);
  if (height === null || ac.trackDeg === null || ac.groundSpeedKts === null) return false;
  const offTrack = Math.abs(((ac.trackDeg - jumpRun.headingTrueDeg + 540) % 360) - 180);
  return (
    height > config.profile.exitAltitudeFt - 1000 &&
    Math.abs(ac.verticalRateFpm ?? 0) < LEVEL_FPM &&
    milesFromDz < 3 &&
    offTrack < 25
  );
}

/** Short status for the board, when there is something useful to say */
export function describeFlight(ac: AircraftPosition, config: DropzoneConfig): string | null {
  const height = heightAboveField(ac, config);
  const rate = ac.verticalRateFpm;
  if (height === null || rate === null) return null;
  if (rate < -LEVEL_FPM) return "Descending";
  const toGo = config.profile.exitAltitudeFt - height;
  if (toGo < 500) return "At altitude";
  if (rate < LEVEL_FPM) return null;
  return `~${Math.max(1, Math.round(toGo / rate))} min to altitude`;
}
