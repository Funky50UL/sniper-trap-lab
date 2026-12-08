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

test("bots execute buys and partial exits with finite portfolio PnL", () => {
  const result = runSimulation({ seed: 21, tokenCount: 2, botCount: 100 });
  assert.ok(result.summary.buyCount > 0);
  assert.ok(result.summary.sellCount > 0);
  assert.equal(result.summary.buyCount + result.summary.sellCount, result.executed);
  assert.ok(Number.isFinite(result.summary.totalPnl));
  assert.equal(result.bots.length, 100);
  assert.ok(result.bots.every(bot => Number.isFinite(bot.pnl) && Number.isFinite(bot.pnlPct)));
});

test("validates liquidity, fees, seed and bot limits", () => {
  assert.throws(() => runSimulation({ initialLiquidity: 0 }), RangeError);
  assert.throws(() => runSimulation({ feeBps: 10000 }), RangeError);
  assert.throws(() => runSimulation({ seed: 1.5 }), RangeError);
  assert.throws(() => runSimulation({ botCount: 10001 }), RangeError);
});
