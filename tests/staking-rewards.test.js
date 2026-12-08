import test from "node:test";
import assert from "node:assert/strict";
import { createStakingAccess, setStakingPeriod, submitStake, withdrawStake, earlyExitStake } from "../src/engine/staking-access.js";
import { createStakingRewards, previewStakingReward, claimStakingRewards } from "../src/engine/staking-rewards.js";

const year = 365 * 24 * 60 * 60 * 1000;
function fundedStake({ lockPeriodMs = 0, aprBps = 1000, reserve = 100 } = {}) {
  let staking = createStakingAccess({ mode: "team-only", teamWallets: ["team"], lockPeriodMs, balances: { user: { T: 100 }, team: { T: 10 } } });
  staking = setStakingPeriod(staking, { action: "open", wallet: "team", now: 0 }).state;
  staking = submitStake(staking, { wallet: "user", tokenId: "T", amount: 50, now: 0 }).state;
  const rewards = createStakingRewards({ aprBps, lockPeriodMs, reserveByToken: { T: reserve } });
  return { staking, rewards };
}

test("simple APR accrual is proportional to principal and elapsed time", () => {
  const { staking, rewards } = fundedStake();
  assert.equal(previewStakingReward(staking, rewards, { wallet: "user", tokenId: "T", now: year }).accrued, 5);
});

test("claims pay once and reduce the finite reserve", () => {
  const { staking, rewards } = fundedStake({ reserve: 4 });
  const result = claimStakingRewards(staking, rewards, { wallet: "user", tokenId: "T", now: year });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /Insufficient/);
  const funded = createStakingRewards({ aprBps: 1000, lockPeriodMs: 0, reserveByToken: { T: 10 } });
  const paid = claimStakingRewards(staking, funded, { wallet: "user", tokenId: "T", now: year });
  assert.equal(paid.allowed, true);
  assert.equal(paid.rewardsState.reserveByToken.T, 5);
  const duplicate = claimStakingRewards(paid.stakingState, paid.rewardsState, { wallet: "user", tokenId: "T", now: year });
  assert.equal(duplicate.allowed, false);
});

test("lock prevents early withdrawal but maturity unlocks principal", () => {
  const { staking } = fundedStake({ lockPeriodMs: 1000 });
  const early = withdrawStake(staking, { wallet: "user", tokenId: "T", amount: 50, now: 999 });
  assert.equal(early.allowed, false);
  assert.match(early.reason, /locked/);
  const mature = withdrawStake(staking, { wallet: "user", tokenId: "T", amount: 50, now: 1000 });
  assert.equal(mature.allowed, true);
});

test("closed-period positions stop accruing at withdrawal time", () => {
  const { staking, rewards } = fundedStake({ lockPeriodMs: 0 });
  const withdrawn = withdrawStake(staking, { wallet: "user", tokenId: "T", amount: 50, now: year / 2 });
  const preview = previewStakingReward(withdrawn.state, rewards, { wallet: "user", tokenId: "T", now: year });
  assert.equal(preview.accrued, 2.5);
});

test("invalid reward settings are rejected", () => {
  assert.throws(() => createStakingRewards({ aprBps: -1 }), /APR/);
  assert.throws(() => createStakingRewards({ lockPeriodMs: -1 }), /Lock period/);
  assert.throws(() => createStakingRewards({ reserveByToken: { T: -1 } }), /reserve/);
});

test("tier APR is used instead of the fallback APR", () => {
  let staking = createStakingAccess({ mode: "team-only", teamWallets: ["team"], balances: { user: { T: 100 }, team: { T: 10 } } });
  staking = setStakingPeriod(staking, { action: "open", wallet: "team", now: 0 }).state;
  staking = submitStake(staking, { wallet: "user", tokenId: "T", amount: 50, tierId: "gold", now: 0 }).state;
  const rewards = createStakingRewards({ aprBps: 500, reserveByToken: { T: 100 } });
  assert.equal(previewStakingReward(staking, rewards, { wallet: "user", tokenId: "T", now: year }).accrued, 5);
});

test("partial early exit after a claim preserves claimed reward accounting", () => {
  let staking = createStakingAccess({ mode: "team-only", teamWallets: ["team"], balances: { user: { T: 100 }, team: { T: 10 } } });
  staking = setStakingPeriod(staking, { action: "open", wallet: "team", now: 0 }).state;
  staking = submitStake(staking, { wallet: "user", tokenId: "T", amount: 50, tierId: "gold", now: 0 }).state;
  const rewards = createStakingRewards({ aprBps: 500, reserveByToken: { T: 100 } });
  const paid = claimStakingRewards(staking, rewards, { wallet: "user", tokenId: "T", now: year * 30 / 365 });
  assert.equal(paid.allowed, true);
  const exited = earlyExitStake(paid.stakingState, { wallet: "user", tokenId: "T", amount: 20, now: year * 60 / 365 });
  assert.equal(exited.allowed, true);
  const preview = previewStakingReward(exited.state, paid.rewardsState, { wallet: "user", tokenId: "T", now: year });
  assert.ok(Math.abs(preview.accrued - (1065 / 365)) < 1e-10);
});
