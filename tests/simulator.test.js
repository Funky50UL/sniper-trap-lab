import test from "node:test";
import assert from "node:assert/strict";
import { runSimulation } from "../src/engine/simulator.js";

test("simulation is deterministic for a fixed seed", () => {
  const a = runSimulation({ seed: 7, tokenCount: 3, botCount: 50 });
  const b = runSimulation({ seed: 7, tokenCount: 3, botCount: 50 });
  assert.deepEqual(a, b);
});

test("supports one to five tokens and rejects six", () => {
  assert.equal(runSimulation({ tokenCount: 1, botCount: 10 }).markets.length, 1);
  assert.equal(runSimulation({ tokenCount: 5, botCount: 10 }).markets.length, 5);
  assert.throws(() => runSimulation({ tokenCount: 6 }), RangeError);
});
