import test from "node:test";
import assert from "node:assert/strict";
import { createTokenBurnPolicy, submitTokenBurn } from "../src/engine/token-burn.js";

const at = 1_800_000_000_000;
const team = "EQ-team-wallet-001";
const outsider = "EQ-outsider-wallet-999";
const initial = {
  [team]: { "TOKEN-1": 100, "TOKEN-2": 25 },
  [outsider]: { "TOKEN-1": 50 }
};

test("off mode disables burns and records the rejected attempt", () => {
  const state = createTokenBurnPolicy({ mode: "off", teamWallets: [team], balances: initial });
  const result = submitTokenBurn(state, { wallet: team, tokenId: "TOKEN-1", amount: 10, now: at });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /disabled/);
  assert.equal(result.state.totalSupply["TOKEN-1"], 150);
  assert.equal(result.state.auditLog.length, 1);
});

test("team-only allows an authorized wallet and reduces balance and supply", () => {
  const state = createTokenBurnPolicy({ mode: "team-only", teamWallets: [team], balances: initial });
  const result = submitTokenBurn(state, { wallet: team, tokenId: "TOKEN-1", amount: 40, now: at });
  assert.equal(result.allowed, true);
  assert.equal(result.state.balances[team]["TOKEN-1"], 60);
  assert.equal(result.state.totalSupply["TOKEN-1"], 110);
  assert.equal(result.state.burnedAmount["TOKEN-1"], 40);
  assert.equal(result.state.totalSupply["TOKEN-2"], 25);
});

test("team-only blocks wallets outside the allowlist without changing balances", () => {
  const state = createTokenBurnPolicy({ mode: "team-only", teamWallets: [team], balances: initial });
  const result = submitTokenBurn(state, { wallet: outsider, tokenId: "TOKEN-1", amount: 10, now: at });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /allowlist/);
  assert.equal(result.state.totalSupply["TOKEN-1"], 150);
});

test("insufficient simulated balance is rejected and audited", () => {
  const state = createTokenBurnPolicy({ mode: "team-only", teamWallets: [team], balances: initial });
  const result = submitTokenBurn(state, { wallet: team, tokenId: "TOKEN-1", amount: 101, now: at });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /insufficient/);
  assert.equal(result.state.balances[team]["TOKEN-1"], 100);
});

test("invalid amounts, identifiers, modes and wallet lists are rejected", () => {
  assert.throws(() => createTokenBurnPolicy({ mode: "public" }), /Unknown token burn access mode/);
  assert.throws(() => createTokenBurnPolicy({ teamWallets: ["", team] }), /non-empty/);
  assert.throws(() => createTokenBurnPolicy({ teamWallets: [team, team] }), /unique/);
  const state = createTokenBurnPolicy({ mode: "team-only", teamWallets: [team], balances: initial });
  for (const amount of [0, -1, Infinity, NaN]) {
    assert.throws(() => submitTokenBurn(state, { wallet: team, tokenId: "TOKEN-1", amount, now: at }), /positive and finite/);
  }
  assert.throws(() => submitTokenBurn(state, { wallet: team, tokenId: "", amount: 1, now: at }), /token ID/);
});

test("audit log records accepted and rejected attempts in order", () => {
  let state = createTokenBurnPolicy({ mode: "team-only", teamWallets: [team], balances: initial });
  state = submitTokenBurn(state, { wallet: outsider, tokenId: "TOKEN-1", amount: 1, now: at }).state;
  state = submitTokenBurn(state, { wallet: team, tokenId: "TOKEN-1", amount: 1, now: at + 1 }).state;
  assert.deepEqual(state.auditLog.map(entry => entry.allowed), [false, true]);
  assert.deepEqual(state.auditLog.map(entry => entry.at), [at, at + 1]);
});
