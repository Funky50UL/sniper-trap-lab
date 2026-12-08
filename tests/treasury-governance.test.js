import test from "node:test";
import assert from "node:assert/strict";
import {
  createTreasuryGovernance, submitGovernedTransfer, approveTreasuryProposal,
  executeTreasuryProposal, cancelTreasuryProposal
} from "../src/engine/treasury-governance.js";

const balances = { liquidity: 50, developers: 20, burn: 10, reserve: 20 };
const at = 1_800_000_000_000;

test("small transfer executes immediately and is audited", () => {
  const state = createTreasuryGovernance(balances);
  const next = submitGovernedTransfer(state, { from: "reserve", to: "developers", amount: 5, proposer: "treasurer", now: at });
  assert.equal(next.treasury.balances.reserve, 15);
  assert.equal(next.proposals[0].status, "executed");
  assert.equal(next.auditLog[0].action, "immediate-transfer");
});

test("large transfer requires two independent approvals and 72-hour timelock", () => {
  let state = createTreasuryGovernance(balances);
  state = submitGovernedTransfer(state, { from: "liquidity", to: "reserve", amount: 10, proposer: "treasurer", now: at });
  assert.equal(state.proposals[0].status, "pending");
  assert.equal(state.treasury.balances.liquidity, 50);
  assert.throws(() => executeTreasuryProposal(state, { proposalId: 1, now: at + 259_200_000 }), /Not enough/);
  state = approveTreasuryProposal(state, { proposalId: 1, approver: "guardian-1", now: at + 1 });
  assert.throws(() => executeTreasuryProposal(state, { proposalId: 1, now: at + 259_200_000 }), /Not enough/);
  state = approveTreasuryProposal(state, { proposalId: 1, approver: "guardian-2", now: at + 2 });
  assert.throws(() => executeTreasuryProposal(state, { proposalId: 1, now: at + 259_199_999 }), /Timelock/);
  state = executeTreasuryProposal(state, { proposalId: 1, now: at + 259_200_000 });
  assert.equal(state.proposals[0].status, "executed");
  assert.equal(state.treasury.balances.liquidity, 40);
  assert.equal(state.treasury.balances.reserve, 30);
  assert.equal(state.auditLog.length, 4);
});

test("proposer cannot approve own proposal and duplicate approvals are rejected", () => {
  let state = createTreasuryGovernance(balances);
  state = submitGovernedTransfer(state, { from: "liquidity", to: "reserve", amount: 10, proposer: "guardian-1", now: at });
  assert.throws(() => approveTreasuryProposal(state, { proposalId: 1, approver: "guardian-1", now: at }), /own proposal/);
  state = approveTreasuryProposal(state, { proposalId: 1, approver: "guardian-2", now: at });
  assert.throws(() => approveTreasuryProposal(state, { proposalId: 1, approver: "guardian-2", now: at }), /already approved/);
  assert.throws(() => approveTreasuryProposal(state, { proposalId: 1, approver: "outsider", now: at }), /authorized/);
});

test("pending proposals reserve source funds against overcommitment", () => {
  let state = createTreasuryGovernance({ liquidity: 10, developers: 0, burn: 0, reserve: 0 });
  state = submitGovernedTransfer(state, { from: "liquidity", to: "reserve", amount: 8, now: at });
  assert.throws(() => submitGovernedTransfer(state, { from: "liquidity", to: "burn", amount: 3, now: at }), /Insufficient/);
});

test("authorized guardian can cancel and release reserved funds", () => {
  let state = createTreasuryGovernance(balances);
  state = submitGovernedTransfer(state, { from: "liquidity", to: "reserve", amount: 10, now: at });
  state = cancelTreasuryProposal(state, { proposalId: 1, actor: "guardian-1", now: at + 5 });
  assert.equal(state.proposals[0].status, "cancelled");
  const next = submitGovernedTransfer(state, { from: "liquidity", to: "burn", amount: 10, now: at + 6 });
  assert.equal(next.proposals[1].status, "pending");
});

test("governance configuration rejects unsafe values", () => {
  assert.throws(() => createTreasuryGovernance(balances, { largeTransferPercent: 0 }), RangeError);
  assert.throws(() => createTreasuryGovernance(balances, { requiredApprovals: 4 }), RangeError);
});

test("selectable 3-of-5 and 4-of-5 modes use the matching guardian set", () => {
  const three = createTreasuryGovernance(balances, { mode: "3of5" });
  assert.equal(three.config.requiredApprovals, 3);
  assert.equal(three.config.approvers.length, 5);
  const four = createTreasuryGovernance(balances, { mode: "4of5" });
  assert.equal(four.config.requiredApprovals, 4);
  assert.equal(four.config.approvers.length, 5);
});

test("disabled multisig executes even a large transfer immediately", () => {
  const state = createTreasuryGovernance(balances, { mode: "off" });
  const next = submitGovernedTransfer(state, { from: "liquidity", to: "reserve", amount: 20, now: at });
  assert.equal(next.proposals[0].status, "executed");
  assert.equal(next.proposals[0].large, true);
  assert.equal(next.treasury.balances.liquidity, 30);
  assert.equal(next.auditLog[0].action, "multisig-disabled-transfer");
});

test("custom threshold and delay are applied without changing selected quorum", () => {
  const state = createTreasuryGovernance(balances, { mode: "3of5", largeTransferPercent: 25, delayMs: 12 * 3600000 });
  const next = submitGovernedTransfer(state, { from: "liquidity", to: "reserve", amount: 25, now: at });
  assert.equal(next.proposals[0].executeAfter, at + 12 * 3600000);
  assert.equal(state.config.requiredApprovals, 3);
});
