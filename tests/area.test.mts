import assert from "node:assert/strict";
import { test } from "node:test";
import { areaInputValue, toDonums, toSquareMeters } from "../src/lib/area";

test("Syrian metric donums convert both directions", () => {
  assert.equal(toSquareMeters(1), 1000);
  assert.equal(toDonums(2500), 2.5);
  assert.equal(toSquareMeters(0.125), 125);
  assert.equal(areaInputValue(toDonums(125)), "0.125");
  assert.equal(areaInputValue(toSquareMeters(0.125)), "125");
});
