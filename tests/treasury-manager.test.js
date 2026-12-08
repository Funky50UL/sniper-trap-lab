import test from "node:test";
import assert from "node:assert/strict";
import { createTreasuryManager, transferTreasuryFunds } from "../src/engine/treasury-manager.js";

test("manager starts with supplied balances and calculates total", () => {
  const manager = createTreasuryManager({ liquidity: 40, developers: 20, burn: 20, reserve: 20, stakingRewards: 0 });
  assert.deepEqual(manager.balances, { liquidity: 40, developers: 20, burn: 20, reserve: 20, stakingRewards: 0 });
  assert.equal(manager.total, 100);
  assert.deepEqual(manager.ledger, []);
});

test("transfer moves funds and records resulting balances", () => {
  const start = createTreasuryManager({ liquidity: 40, developers: 20, burn: 20, reserve: 20 });
  const next = transferTreasuryFunds(start, { from: "reserve", to: "liquidity", amount: 7.5 });
  assert.deepEqual(next.balances, { liquidity: 47.5, developers: 20, burn: 20, reserve: 12.5, stakingRewards: 0 });
  assert.equal(next.total, 100);
  assert.equal(next.ledger.length, 1);
  assert.deepEqual(next.ledger[0].balancesAfter, next.balances);
  assert.deepEqual(start.balances, { liquidity: 40, developers: 20, burn: 20, reserve: 20, stakingRewards: 0 });
});

test("multiple transfers preserve treasury total and append ordered entries", () => {
  let manager = createTreasuryManager({ liquidity: 10, developers: 5, burn: 2, reserve: 3 });
  manager = transferTreasuryFunds(manager, { from: "liquidity", to: "developers", amount: 4 });
  manager = transferTreasuryFunds(manager, { from: "developers", to: "burn", amount: 1.25 });
  assert.equal(manager.total, 20);
  assert.deepEqual(manager.ledger.map(entry => entry.id), [1, 2]);
  assert.equal(manager.balances.liquidity, 6);
  assert.equal(manager.balances.developers, 7.75);
  assert.equal(manager.balances.burn, 3.25);
});

test("transfer rejects insufficient funds, invalid amounts and same bucket", () => {
  const manager = createTreasuryManager({ reserve: 3 });
  for (const amount of [0, -1, NaN, Infinity]) {
    assert.throws(() => transferTreasuryFunds(manager, { from: "reserve", to: "burn", amount }), RangeError);
  }
  assert.throws(() => transferTreasuryFunds(manager, { from: "reserve", to: "burn", amount: 4 }), /Insufficient/);
  assert.throws(() => transferTreasuryFunds(manager, { from: "reserve", to: "reserve", amount: 1 }), /different/);
  assert.throws(() => transferTreasuryFunds(manager, { from: "unknown", to: "reserve", amount: 1 }), /Unknown/);
});

test("manager rejects negative or non-finite starting balances", () => {
  assert.throws(() => createTreasuryManager({ liquidity: -1 }), RangeError);
  assert.throws(() => createTreasuryManager({ reserve: NaN }), RangeError);
});

test("staking reward bucket cannot be manually drained or funded from arbitrary buckets", () => {
  const manager = createTreasuryManager({ reserve: 10, stakingRewards: 5 });
  assert.throws(() => transferTreasuryFunds(manager, { from: "stakingRewards", to: "reserve", amount: 1 }), /audited reward claim/);
  assert.throws(() => transferTreasuryFunds(manager, { from: "liquidity", to: "stakingRewards", amount: 1 }), /reserve bucket/);
});
