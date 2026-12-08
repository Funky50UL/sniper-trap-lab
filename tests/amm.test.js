import test from "node:test";
import assert from "node:assert/strict";
import { ConstantProductAMM } from "../src/engine/amm.js";

test("buy changes reserves and returns positive output", () => {
  const amm = new ConstantProductAMM({ baseReserve: 1000, quoteReserve: 10 });
  const result = amm.buyBase(1);
  assert.ok(result.amountOut > 0);
  assert.ok(amm.baseReserve < 1000);
  assert.equal(amm.quoteReserve, 11);
});

test("sell returns quote and invalid amounts throw", () => {
  const amm = new ConstantProductAMM({ baseReserve: 1000, quoteReserve: 10 });
  assert.ok(amm.sellBase(10).amountOut > 0);
  assert.throws(() => amm.buyBase(0), RangeError);
});

test("fee is reflected in output", () => {
  const noFee = new ConstantProductAMM({ baseReserve: 1000, quoteReserve: 10, feeBps: 0 });
  const fee = new ConstantProductAMM({ baseReserve: 1000, quoteReserve: 10, feeBps: 100 });
  assert.ok(noFee.buyBase(1).amountOut > fee.buyBase(1).amountOut);
});
