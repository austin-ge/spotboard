import assert from "node:assert/strict";
import test from "node:test";
import { describeFlight, isOnJumpRun } from "@/lib/adsb/flight";
import type { AircraftPosition } from "@/lib/adsb/types";
import { CONFIG } from "@/lib/config";
import type { JumpRunResult } from "@/lib/winds/types";

const config = { ...CONFIG, fieldElevationFt: 788, profile: { ...CONFIG.profile, exitAltitudeFt: 13500 } };
const plane = (p: Partial<AircraftPosition>): AircraftPosition => ({
  hex: "a93270", lat: 0, lon: 0, altitudeFt: 14288, groundSpeedKts: 100, trackDeg: 2,
  verticalRateFpm: 0, isJumpPlane: true, onJumpRun: false, ...p,
});
const run = { headingTrueDeg: 355 } as JumpRunResult;

test("time to altitude counts from the field, not sea level", () => {
  assert.equal(describeFlight(plane({ altitudeFt: 9288, verticalRateFpm: 1000 }), config), "~5 min to altitude");
  assert.equal(describeFlight(plane({}), config), "At altitude");
  assert.equal(describeFlight(plane({ altitudeFt: 9000, verticalRateFpm: -3000 }), config), "Descending");
  assert.equal(describeFlight(plane({ altitudeFt: null }), config), null);
});

test("on jump run only when high, level, close and lined up", () => {
  assert.equal(isOnJumpRun(plane({}), 1, run, config), true); // 7 degrees off, through north
  assert.equal(isOnJumpRun(plane({ altitudeFt: 9000 }), 1, run, config), false);
  assert.equal(isOnJumpRun(plane({ verticalRateFpm: 900 }), 1, run, config), false);
  assert.equal(isOnJumpRun(plane({}), 8, run, config), false);
  assert.equal(isOnJumpRun(plane({ trackDeg: 180 }), 1, run, config), false);
});
