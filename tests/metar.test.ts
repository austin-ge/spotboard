import assert from "node:assert/strict";
import test from "node:test";
import { parseMetar } from "@/lib/metar";

const base = { icaoId: "KENW", obsTime: 1798386780, rawOb: "METAR KENW", visib: "10+", temp: 1.1, fltCat: "VFR" };

test("wind, gusts and clear sky", () => {
  const m = parseMetar({ ...base, wdir: 320, wspd: 9, wgst: 21, cover: "CLR", clouds: [] })!;
  assert.deepEqual([m.windDirectionDeg, m.windKts, m.gustKts, m.sky, m.ceilingFt], [320, 9, 21, "Clear", null]);
  assert.equal(m.observedAt, 1798386780000);
});

test("the ceiling is the lowest broken or overcast layer", () => {
  const m = parseMetar({ ...base, wdir: 340, wspd: 5, clouds: [
    { cover: "FEW", base: 600 }, { cover: "BKN", base: 1700 }, { cover: "OVC", base: 2200 }] })!;
  assert.equal(m.sky, "Ceiling 1,700 ft");
});

test("fog, variable and missing wind", () => {
  assert.equal(parseMetar({ ...base, wdir: "VRB", wspd: 3, vertVis: 2, clouds: [{ cover: "OVX", base: null }] })!.sky, "Ceiling 200 ft");
  assert.equal(parseMetar({ ...base, wdir: "VRB", wspd: 3 })!.windVariable, true);
  assert.equal(parseMetar(base)!.windKts, null);
  assert.equal(parseMetar(base)!.sky, null);
  assert.equal(parseMetar({ icaoId: "KENW" }), null);
});
