import test from "node:test";
import assert from "node:assert/strict";
import { createTreasury, DEFAULT_TREASURY_ALLOCATION, validateTreasuryAllocation } from "../src/engine/treasury.js";
import { runSimulation } from "../src/engine/simulator.js";

test("default treasury allocation is a complete 100 percent split", () => {
  assert.deepEqual(validateTreasuryAllocation(), { liquidity: 40, developers: 20, burn: 20, reserve: 20 });
  assert.equal(Object.values(DEFAULT_TREASURY_ALLOCATION).reduce((a,b) => a+b, 0), 100);
});

test("allocation distributes every fee exactly once across four buckets", () => {
  const treasury = createTreasury({
    visibleFees: 8,
    hiddenFees: 2,
    allocation: { liquidity: 50, developers: 15, burn: 25, reserve: 10 },
    ledger: [{ id: 1, visibleFee: 8, hiddenFee: 2 }]
  });
  assert.equal(treasury.balance, 10);
  assert.deepEqual(treasury.buckets, { liquidity: 5, developers: 1.5, burn: 2.5, reserve: 1 });
  assert.ok(Math.abs(treasury.allocatedTotal - treasury.balance) < 1e-12);
  assert.equal(treasury.unallocated, 0);
  assert.equal(treasury.ledger[0].balanceAfter, 10);
});

test("simulation exposes treasury bucket balances and respects custom percentages", () => {
  const result = runSimulation({
    seed: 42, botCount: 140, feeBps: 30, hiddenFeeBps: 50,
    treasuryAllocation: { liquidity: 50, developers: 10, burn: 30, reserve: 10 }
  });
  assert.ok(result.treasury.balance > 0);
  assert.ok(Math.abs(result.treasury.buckets.liquidity - result.treasury.balance * 0.5) < 1e-9);
  assert.ok(Math.abs(result.treasury.buckets.developers - result.treasury.balance * 0.1) < 1e-9);
  assert.ok(Math.abs(result.treasury.buckets.burn - result.treasury.balance * 0.3) < 1e-9);
  assert.ok(Math.abs(result.treasury.buckets.reserve - result.treasury.balance * 0.1) < 1e-9);
  assert.equal(result.treasury.ledger.length, result.executed);
});

test("allocation rejects totals other than 100 percent and invalid shares", () => {
  assert.throws(() => validateTreasuryAllocation({ liquidity: 40, developers: 20, burn: 20, reserve: 10 }), RangeError);
  assert.throws(() => validateTreasuryAllocation({ liquidity: -1, developers: 21, burn: 40, reserve: 40 }), RangeError);
  assert.throws(() => runSimulation({ treasuryAllocation: { liquidity: 25, developers: 25, burn: 25, reserve: 20 } }), RangeError);
});

test("zero fee treasury remains empty while retaining allocation settings", () => {
  const result = runSimulation({ seed: 2, botCount: 80, feeBps: 0, hiddenFeeBps: 0 });
  assert.equal(result.treasury.balance, 0);
  assert.deepEqual(result.treasury.buckets, { liquidity: 0, developers: 0, burn: 0, reserve: 0 });
  assert.equal(result.treasury.unallocated, 0);
});
