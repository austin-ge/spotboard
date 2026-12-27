import assert from "node:assert/strict";
import test from "node:test";
import { tailNumberToHex } from "@/lib/adsb/nnumber";

test("known tail numbers", () => {
  assert.equal(tailNumberToHex("N1"), "a00001");
  assert.equal(tailNumberToHex("N1A"), "a00002");
  assert.equal(tailNumberToHex("n628ts"), "a835af");
  assert.equal(tailNumberToHex("N99999"), "adf7c7");
});

test("rejects typos", () => {
  for (const bad of ["12345", "N0123", "N12I", "N123456", "N1234AB"]) {
    assert.throws(() => tailNumberToHex(bad));
  }
});
