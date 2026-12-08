import test from "node:test";
import assert from "node:assert/strict";
import { createStakingAccess, setStakingPeriod, submitStake, withdrawStake } from "../src/engine/staking-access.js";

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
  assert.throws(() => setup().config.teamWallets.push("x"), TypeError);
  assert.throws(() => submitStake(setup(), { wallet: "user-1", tokenId: "TOKEN-1", amount: 0 }), /positive/);
  assert.throws(() => createStakingAccess({ teamWallets: ["x", "x"] }), /unique/);
});
