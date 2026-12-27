import assert from "node:assert/strict";
import test from "node:test";
import { CONFIG } from "@/lib/config";
import { parseStation } from "@/lib/surface";
import { parseForecast, type ForecastResponse } from "@/lib/winds/forecast";
import { computeJumpRun, findStrongWinds, trueAirspeed } from "@/lib/winds/jumprun";
import type { WindLayer } from "@/lib/winds/types";

const FT = 3.28084;
const NOW = 1_800_000_000_000;

/** One-hour forecast from [pressure level, ft above sea level, knots, direction] rows */
function forecast(
  surface: [number, number],
  levels: [number, number, number | null, number][]
): ForecastResponse {
  const hourly: ForecastResponse["hourly"] = {
    time: [NOW / 1000],
    wind_speed_10m: [surface[0]],
    wind_direction_10m: [surface[1]],
  };
  for (const [p, ft, kt, dir] of levels) {
    hourly[`geopotential_height_${p}hPa`] = [ft / FT];
    hourly[`wind_speed_${p}hPa`] = [kt];
    hourly[`wind_direction_${p}hPa`] = [dir];
  }
  return { hourly };
}

const uniform = (speedKts: number, directionDeg: number): WindLayer[] =>
  Array.from({ length: 15 }, (_, i) => ({ altitudeFt: i * 1000, speedKts, directionDeg }));

const near = (actual: number, expected: number, tolerance = 0.011) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

test("heights above sea level become heights above the field, blended between levels", () => {
  const layers = parseForecast(
    forecast([5, 270], [
      [1000, 361, 99, 90], // underground at 788 ft
      [850, 5788, 20, 270], // 5,000 ft above the field
      [700, 10788, 40, 270],
      [500, 15788, 60, 270],
    ]),
    788,
    NOW
  );
  assert.equal(layers.length, 15);
  assert.deepEqual(layers[0], { altitudeFt: 0, speedKts: 5, directionDeg: 270 });
  assert.equal(layers[5].speedKts, 20);
  assert.equal(layers[7].speedKts, 28);
  assert.equal(layers[10].speedKts, 40);
});

test("directions blend the short way through north", () => {
  const layers = parseForecast(
    forecast([10, 350], [[850, 4000, 10, 350], [700, 8100, 10, 10], [500, 14050, 10, 10]]),
    0,
    NOW
  );
  assert.equal(layers[6].directionDeg, 0);
});

test("missing winds are an error, never calm", () => {
  const rows: [number, number, number | null, number][] = [
    [850, 4781, 20, 270], [700, 9882, null, 270], [500, 18000, 40, 270],
  ];
  assert.throws(() => parseForecast(forecast([5, 270], rows), 788, NOW));
  assert.throws(() => parseForecast(forecast([5, 270], rows.slice(0, 1)), 788, NOW));
});

test("offset matches the drift worked out by hand", () => {
  for (const kt of [0, 10, 20, 30]) {
    const { offsetMiles, crossOffsetMiles } = computeJumpRun(uniform(kt, 270), {
      ...CONFIG,
      magneticVariationWestDeg: 0,
      heading: { mode: "FIXED", headingDeg: 270 },
      profile: { exitAltitudeFt: 14000, openingAltitudeFt: 4000, holdingAreaAltitudeFt: 2500, jumpRunAirspeedKnots: 90 },
      drift: { ...CONFIG.drift, canopyForwardSpeedMph: 25, canopyDescentRateMph: 15,
        freefallTerminalVelocityMph: 120, lightToDoorMiles: 0.1, airplaneDriftMiles: 0, maxOffsetMiles: 4 },
    });
    const mph = kt * 1.15078;
    near(offsetMiles, mph * (10000 / 5280 / 120) + (mph - 25) * (1500 / 5280 / 15) + 0.1);
    near(crossOffsetMiles, 0);
  }
});

test("the line moves toward the side the crosswind comes from", () => {
  const north = { ...CONFIG, heading: { mode: "FIXED" as const, headingDeg: 0 } };
  assert.ok(computeJumpRun(uniform(20, 90), north).crossOffsetMiles > 0); // from the right
  assert.ok(computeJumpRun(uniform(20, 270), north).crossOffsetMiles < 0); // from the left
});

test("heading modes", () => {
  const winds = uniform(20, 300);
  assert.equal(computeJumpRun(winds, { ...CONFIG, magneticVariationWestDeg: 0, heading: { mode: "AUTO" } }).headingDeg, 300);
  assert.equal(
    computeJumpRun(winds, { ...CONFIG, heading: { mode: "RUNWAY", headingsDeg: [80, 260] } }).headingDeg, 260);
});

test("the line is always on the upwind side, by the full drift", () => {
  for (const headingDeg of [80, 260]) {
    for (const kt of [5, 10, 20, 40]) {
      for (let from = 0; from < 360; from += 10) {
        const { crossOffsetMiles } = computeJumpRun(uniform(kt, from), {
          ...CONFIG, magneticVariationWestDeg: 0, heading: { mode: "FIXED", headingDeg },
        });
        const fromRight = kt * 1.15078 * Math.sin(((from - headingDeg) * Math.PI) / 180);
        near(crossOffsetMiles, fromRight * (9500 / 5280 / 120 + 1500 / 5280 / 15));
      }
    }
  }
});

test("north winds put the line north of the DZ on either run", () => {
  const offset = (headingDeg: number) =>
    computeJumpRun(uniform(10, 0), { ...CONFIG, heading: { mode: "FIXED", headingDeg } }).crossOffsetMiles;
  assert.ok(offset(260) > 0); // right of a westbound run
  assert.ok(offset(80) < 0); // left of an eastbound run
});

test("a set of two runs doesn't flip on a small wind change", () => {
  const config = { ...CONFIG, magneticVariationWestDeg: 0, heading: { mode: "RUNWAY" as const, headingsDeg: [80, 260] as [number, number] } };
  const pick = (kt: number, from: number, previous?: number) =>
    computeJumpRun(uniform(kt, from), config, previous).headingDeg;
  assert.equal(pick(20, 345), 260);
  assert.equal(pick(20, 355), 80);
  assert.equal(pick(20, 355, 260), 260); // under 2 kt of tailwind
  assert.equal(pick(20, 10, 260), 80); // 7 kt of tailwind
  assert.equal(pick(20, 355, 123), 80); // not one of the runs
});

test("strong upper winds give a notice with the run into the wind", () => {
  const config = { ...CONFIG, magneticVariationWestDeg: 0, strongUpperWindKts: 35,
    heading: { mode: "FIXED" as const, headingDeg: 270 } };
  const check = (kt: number, from: number) =>
    findStrongWinds(uniform(kt, from), computeJumpRun(uniform(kt, from), config), config);
  assert.equal(check(34, 0), null);
  assert.equal(check(35, 0)!.crosswindKts, 35); // from the right, facing west
  assert.equal(check(35, 180)!.crosswindKts, -35);
  assert.equal(check(40, 0)!.intoWind!.headingDeg, 360);
  // Strong winds only lower down are not upper winds
  const low = uniform(10, 0).map((l) => (l.altitudeFt < 9000 ? { ...l, speedKts: 50 } : l));
  assert.equal(findStrongWinds(low, computeJumpRun(low, config), config), null);
});

test("the pilot gets a magnetic heading, the drift uses the true one", () => {
  const west4 = { ...CONFIG, magneticVariationWestDeg: 4 };
  const auto = computeJumpRun(uniform(20, 358), { ...west4, heading: { mode: "AUTO" } });
  assert.deepEqual([auto.headingDeg, auto.headingTrueDeg], [2, 358]);
  const fixed = computeJumpRun(uniform(20, 276), { ...west4, heading: { mode: "FIXED", headingDeg: 280 } });
  assert.deepEqual([fixed.headingDeg, fixed.headingTrueDeg], [280, 276]);
  near(fixed.crossOffsetMiles, 0);
});

test("ground speed starts from true airspeed, not the gauge", () => {
  // Standard atmosphere density ratio at 14,000 ft is 0.6500
  near(trueAirspeed(90, 14000), 90 / Math.sqrt(0.65), 0.1);
  const { groundSpeedKts } = computeJumpRun(uniform(20, 270), {
    ...CONFIG, fieldElevationFt: 788, magneticVariationWestDeg: 0,
    heading: { mode: "FIXED", headingDeg: 270 },
  });
  assert.equal(groundSpeedKts, 92); // 112 true, less 20 headwind
});

test("holding a track in a crosswind costs ground speed", () => {
  const { groundSpeedKts } = computeJumpRun(uniform(40, 0), {
    ...CONFIG, fieldElevationFt: 788, magneticVariationWestDeg: 0,
    heading: { mode: "FIXED", headingDeg: 270 },
  });
  assert.equal(groundSpeedKts, 105); // sqrt(112.2^2 - 40^2)
});

test("station readings: calm is zero, blank is missing", () => {
  const at = "2026-08-30T15:00:00+00:00";
  assert.deepEqual(parseStation({ windspeedmph: "0.0", windgustmph: "", winddir: "0", received_at: at }), {
    speedMph: 0, gustMph: null, directionDeg: 0, observedAt: Date.parse(at),
  });
  assert.equal(parseStation({ received_at: at }), null);
  assert.equal(parseStation({ windspeedmph: "5" }), null);
});
