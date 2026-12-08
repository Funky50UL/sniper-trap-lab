import test from "node:test";
import assert from "node:assert/strict";
import { ConstantProductAMM } from "../src/engine/amm.js";
import { runSimulation } from "../src/engine/simulator.js";

test("hidden buy fee is deducted from received base tokens, separately from AMM fee", () => {
  const plain = new ConstantProductAMM({ baseReserve: 100000, quoteReserve: 100, feeBps: 30, hiddenFeeBps: 0 });
  const charged = new ConstantProductAMM({ baseReserve: 100000, quoteReserve: 100, feeBps: 30, hiddenFeeBps: 100 });
  const a = plain.buyBase(10), b = charged.buyBase(10);
  assert.ok(b.amountOut < a.amountOut);
  assert.ok(b.hiddenFee > 0);
  assert.equal(b.fee, a.fee);
});

test("hidden sell fee is deducted from quote proceeds", () => {
  const plain = new ConstantProductAMM({ baseReserve: 100000, quoteReserve: 100, feeBps: 30, hiddenFeeBps: 0 });
  const charged = new ConstantProductAMM({ baseReserve: 100000, quoteReserve: 100, feeBps: 30, hiddenFeeBps: 100 });
  const a = plain.sellBase(1000), b = charged.sellBase(1000);
  assert.ok(b.amountOut < a.amountOut);
  assert.ok(b.hiddenFee > 0);
  assert.equal(b.fee, a.fee);
});

test("simulation reports visible and hidden fees independently", () => {
  const free = runSimulation({ seed: 7, botCount: 100, feeBps: 30, hiddenFeeBps: 0 });
  const charged = runSimulation({ seed: 7, botCount: 100, feeBps: 30, hiddenFeeBps: 100 });
  assert.equal(free.summary.hiddenFeesQuoteEquivalent, 0);
  assert.ok(charged.summary.hiddenFeesQuoteEquivalent > 0);
  assert.ok(Math.abs(charged.summary.feesQuoteEquivalent - charged.summary.visibleFeesQuoteEquivalent - charged.summary.hiddenFeesQuoteEquivalent) < 1e-9);
  assert.ok(charged.summary.totalEquity < free.summary.totalEquity);
});

test("invalid hidden fee is rejected", () => {
  assert.throws(() => runSimulation({ hiddenFeeBps: 10000 }), RangeError);
});

test("treasury balance equals collected visible and hidden fees with a cumulative ledger", () => {
  const result = runSimulation({ seed: 42, botCount: 160, feeBps: 30, hiddenFeeBps: 50 });
  const { treasury } = result;
  assert.ok(treasury.balance > 0);
  assert.ok(Math.abs(treasury.balance - treasury.visibleFees - treasury.hiddenFees) < 1e-9);
  assert.equal(treasury.ledger.length, result.executed);
  const ledgerTotal = treasury.ledger.reduce((sum, entry) => sum + entry.totalFee, 0);
  assert.ok(Math.abs(ledgerTotal - treasury.balance) < 1e-9);
  assert.ok(Math.abs(treasury.ledger.at(-1).balanceAfter - treasury.balance) < 1e-9);
  for (const entry of treasury.ledger) {
    assert.ok(entry.visibleFee >= 0 && entry.hiddenFee >= 0);
    assert.ok(Math.abs(entry.totalFee - entry.visibleFee - entry.hiddenFee) < 1e-12);
  }
});

test("zero fee configuration leaves treasury empty", () => {
  const result = runSimulation({ seed: 21, botCount: 80, feeBps: 0, hiddenFeeBps: 0 });
  assert.equal(result.treasury.balance, 0);
  assert.equal(result.treasury.visibleFees, 0);
  assert.equal(result.treasury.hiddenFees, 0);
});
