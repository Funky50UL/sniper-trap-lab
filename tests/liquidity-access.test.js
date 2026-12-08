import test from "node:test";
import assert from "node:assert/strict";
import { createLiquidityAccess, authorizeLiquidityAction } from "../src/engine/liquidity-access.js";

const at = 1_800_000_000_000;
const teamWallet = "EQ-team-wallet-001";
const outsiderWallet = "EQ-outsider-wallet-999";

test("off mode allows pool creation and liquidity additions from any wallet", () => {
  let state = createLiquidityAccess({ mode: "off", teamWallets: [teamWallet] });
  for (const action of ["create-pool", "add-liquidity"]) {
    const result = authorizeLiquidityAction(state, { action, wallet: outsiderWallet, now: at });
    assert.equal(result.allowed, true);
    state = result.state;
  }
  assert.equal(state.auditLog.length, 2);
});

test("team-only blocks outsiders from creating pools and adding liquidity", () => {
  let state = createLiquidityAccess({ mode: "team-only", teamWallets: [teamWallet] });
  for (const action of ["create-pool", "add-liquidity"]) {
    const result = authorizeLiquidityAction(state, { action, wallet: outsiderWallet, now: at });
    assert.equal(result.allowed, false);
    assert.match(result.reason, /not on the project team allowlist/);
    state = result.state;
  }
  assert.equal(state.auditLog.every(entry => !entry.allowed), true);
});

test("team-only allows team wallets and keeps buys and sells open to everyone", () => {
  let state = createLiquidityAccess({ mode: "team-only", teamWallets: [teamWallet] });
  const create = authorizeLiquidityAction(state, { action: "create-pool", wallet: teamWallet, now: at });
  assert.equal(create.allowed, true);
  state = create.state;
  for (const action of ["buy", "sell"]) {
    const result = authorizeLiquidityAction(state, { action, wallet: outsiderWallet, now: at });
    assert.equal(result.allowed, true);
    state = result.state;
  }
});

test("allowlist validation rejects blank and duplicate entries", () => {
  assert.throws(() => createLiquidityAccess({ teamWallets: [" "] }), /non-empty/);
  assert.throws(() => createLiquidityAccess({ teamWallets: [teamWallet, teamWallet] }), /unique/);
});

test("unknown modes and actions are rejected", () => {
  assert.throws(() => createLiquidityAccess({ mode: "everyone-except-team" }), /Unknown liquidity access mode/);
  const state = createLiquidityAccess({ mode: "team-only" });
  assert.throws(() => authorizeLiquidityAction(state, { action: "withdraw", wallet: teamWallet, now: at }), /Unknown liquidity action/);
});

test("denied and allowed actions are both recorded in the audit log", () => {
  let state = createLiquidityAccess({ mode: "team-only", teamWallets: [teamWallet] });
  state = authorizeLiquidityAction(state, { action: "add-liquidity", wallet: outsiderWallet, now: at }).state;
  state = authorizeLiquidityAction(state, { action: "add-liquidity", wallet: teamWallet, now: at + 1 }).state;
  assert.deepEqual(state.auditLog.map(entry => entry.allowed), [false, true]);
  assert.deepEqual(state.auditLog.map(entry => entry.at), [at, at + 1]);
});
