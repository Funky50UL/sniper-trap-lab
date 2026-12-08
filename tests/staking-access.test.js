import test from "node:test";
import assert from "node:assert/strict";
import { createStakingAccess, setStakingPeriod, submitStake, withdrawStake, earlyExitStake, getStakingVipStatus } from "../src/engine/staking-access.js";

const setup = () => createStakingAccess({
  mode: "team-only", teamWallets: ["team-1"],
  balances: { "user-1": { "TOKEN-1": 100 }, "team-1": { "TOKEN-1": 50 } }
});

test("only team wallet can open and close periods", () => {
  let state = setup();
  let result = setStakingPeriod(state, { action: "open", wallet: "user-1", now: 1 });
  assert.equal(result.allowed, false);
  result = setStakingPeriod(state, { action: "open", wallet: "team-1", now: 2 });
  state = result.state;
  assert.equal(result.allowed, true);
  assert.equal(state.period.status, "open");
  result = setStakingPeriod(state, { action: "close", wallet: "team-1", now: 3 });
  assert.equal(result.state.period.status, "closed");
});

test("all wallets can stake while the team-opened period is open", () => {
  let state = setup();
  state = setStakingPeriod(state, { action: "open", wallet: "team-1" }).state;
  const result = submitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 25 });
  assert.equal(result.allowed, true);
  assert.equal(result.state.balances["user-1"]["TOKEN-1"], 75);
  assert.equal(result.state.staked["user-1"]["TOKEN-1"], 25);
  assert.equal(result.state.totalStaked["TOKEN-1"], 25);
});

test("closed period blocks new deposits", () => {
  const result = submitStake(setup(), { wallet: "user-1", tokenId: "TOKEN-1", amount: 10 });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /closed/);
});

test("off mode blocks period management and deposits", () => {
  let state = createStakingAccess({ mode: "off", teamWallets: ["team-1"], balances: { user: { T: 5 } } });
  let result = setStakingPeriod(state, { action: "open", wallet: "team-1" });
  state = result.state;
  assert.equal(result.allowed, false);
  result = submitStake(state, { wallet: "user", tokenId: "T", amount: 1 });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /disabled/);
});

test("withdrawal remains available after period closes", () => {
  let state = setup();
  state = setStakingPeriod(state, { action: "open", wallet: "team-1" }).state;
  state = submitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 30 }).state;
  state = setStakingPeriod(state, { action: "close", wallet: "team-1" }).state;
  const result = withdrawStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 10 });
  assert.equal(result.allowed, true);
  assert.equal(result.state.balances["user-1"]["TOKEN-1"], 80);
  assert.equal(result.state.totalStaked["TOKEN-1"], 20);
});

test("invalid amounts and duplicate team wallets are rejected", () => {
  assert.throws(() => submitStake(setup(), { wallet: "user-1", tokenId: "TOKEN-1", amount: 0 }), /positive/);
  assert.throws(() => createStakingAccess({ teamWallets: ["x", "x"] }), /unique/);
});

test("staking tiers set their own APR, lock, and VIP status", () => {
  let state = setup();
  state = setStakingPeriod(state, { action: "open", wallet: "team-1", now: 0 }).state;
  const result = submitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 20, tierId: "gold", now: 0 });
  const position = result.state.positions[0];
  assert.equal(position.aprBps, 1000);
  assert.equal(position.lockUntil, 90 * 24 * 60 * 60 * 1000);
  assert.equal(getStakingVipStatus(result.state, "user-1").level, "Gold");
});

test("early exit applies tier penalty and returns only net principal", () => {
  let state = setup();
  state = setStakingPeriod(state, { action: "open", wallet: "team-1", now: 0 }).state;
  state = submitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 20, tierId: "silver", now: 0 }).state;
  const result = earlyExitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 20, now: 1000 });
  assert.equal(result.allowed, true);
  assert.equal(result.entry.penalty, 1);
  assert.equal(result.entry.returned, 19);
  assert.equal(result.state.balances["user-1"]["TOKEN-1"], 99);
  assert.equal(result.state.totalStaked["TOKEN-1"], 0);
  assert.equal(result.state.penaltiesByToken["TOKEN-1"], 1);
  assert.equal(getStakingVipStatus(result.state, "user-1").level, "Member");
});

test("partial early exit preserves remaining principal and VIP status", () => {
  let state = setup();
  state = setStakingPeriod(state, { action: "open", wallet: "team-1", now: 0 }).state;
  state = submitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 40, tierId: "diamond", now: 0 }).state;
  const result = earlyExitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 10, now: 1000 });
  assert.equal(result.entry.penalty, 1.5);
  assert.equal(result.entry.returned, 8.5);
  assert.equal(result.state.staked["user-1"]["TOKEN-1"], 30);
  assert.equal(result.state.totalStaked["TOKEN-1"], 30);
  assert.equal(getStakingVipStatus(result.state, "user-1").level, "Platinum");
});

test("early exit rejects more than the locked principal", () => {
  let state = setup();
  state = setStakingPeriod(state, { action: "open", wallet: "team-1", now: 0 }).state;
  state = submitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 20, tierId: "silver", now: 0 }).state;
  const result = earlyExitStake(state, { wallet: "user-1", tokenId: "TOKEN-1", amount: 21, now: 1000 });
  assert.equal(result.allowed, false);
  assert.equal(result.state.staked["user-1"]["TOKEN-1"], 20);
});
