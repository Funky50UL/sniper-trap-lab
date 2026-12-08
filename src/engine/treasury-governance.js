import { createTreasuryManager, transferTreasuryFunds, TREASURY_BUCKETS } from "./treasury-manager.js";

export const DEFAULT_GOVERNANCE = Object.freeze({
  largeTransferPercent: 10,
  delayMs: 72 * 60 * 60 * 1000,
  requiredApprovals: 2,
  approvers: Object.freeze(["guardian-1", "guardian-2", "guardian-3"])
});

function validateConfig(config) {
  if (!Number.isFinite(config.largeTransferPercent) || config.largeTransferPercent <= 0 || config.largeTransferPercent > 100) {
    throw new RangeError("Large transfer threshold must be in (0, 100]");
  }
  if (!Number.isFinite(config.delayMs) || config.delayMs < 0) throw new RangeError("Timelock delay must be non-negative");
  if (!Number.isInteger(config.requiredApprovals) || config.requiredApprovals < 1) throw new RangeError("At least one approval is required");
  if (!Array.isArray(config.approvers) || config.approvers.length < config.requiredApprovals ||
      new Set(config.approvers).size !== config.approvers.length ||
      config.approvers.some(id => typeof id !== "string" || !id.trim())) {
    throw new RangeError("Approver list must contain enough unique actor IDs");
  }
  return config;
}

export function createTreasuryGovernance(initialBalances = {}, overrides = {}) {
  const config = validateConfig({ ...DEFAULT_GOVERNANCE, ...overrides });
  const treasury = createTreasuryManager(initialBalances);
  return {
    treasury,
    config: { ...config, approvers: [...config.approvers] },
    proposals: [],
    auditLog: []
  };
}

function availableBalance(state, bucket) {
  const reserved = state.proposals
    .filter(p => p.status === "pending" && p.from === bucket)
    .reduce((sum, p) => sum + p.amount, 0);
  return state.treasury.balances[bucket] - reserved;
}

export function submitGovernedTransfer(state, { from, to, amount, proposer = "treasurer", now = Date.now() } = {}) {
  if (!state || !state.treasury) throw new TypeError("Governance state is required");
  if (!TREASURY_BUCKETS.includes(from) || !TREASURY_BUCKETS.includes(to)) throw new RangeError("Unknown treasury bucket");
  if (from === to) throw new RangeError("Source and destination must be different");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Transfer amount must be positive and finite");
  if (typeof proposer !== "string" || !proposer.trim()) throw new TypeError("A proposer ID is required");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  if (amount > availableBalance(state, from) + 1e-12) throw new RangeError("Insufficient unreserved source balance");

  const largeThreshold = state.treasury.total * state.config.largeTransferPercent / 100;
  const id = state.proposals.length + 1;
  const isLarge = amount >= largeThreshold && largeThreshold > 0;
  if (!isLarge) {
    const treasury = transferTreasuryFunds(state.treasury, { from, to, amount });
    const proposal = { id, from, to, amount, proposer, status: "executed", large: false, approvals: [], requestedAt: now, executedAt: now, executeAfter: now };
    return {
      ...state, treasury,
      proposals: [...state.proposals, proposal],
      auditLog: [...state.auditLog, { id, action: "immediate-transfer", actor: proposer, at: now, status: "executed" }]
    };
  }

  const proposal = {
    id, from, to, amount, proposer, status: "pending", large: true,
    approvals: [], requestedAt: now, executeAfter: now + state.config.delayMs
  };
  return {
    ...state,
    proposals: [...state.proposals, proposal],
    auditLog: [...state.auditLog, { id, action: "proposal-created", actor: proposer, at: now, status: "pending" }]
  };
}

export function approveTreasuryProposal(state, { proposalId, approver, now = Date.now() } = {}) {
  const proposal = state.proposals.find(p => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") throw new RangeError("Pending proposal not found");
  if (!state.config.approvers.includes(approver)) throw new RangeError("Actor is not an authorized approver");
  if (approver === proposal.proposer) throw new RangeError("Proposer cannot approve their own proposal");
  if (proposal.approvals.includes(approver)) throw new RangeError("This approver has already approved");
  const updated = { ...proposal, approvals: [...proposal.approvals, approver] };
  return {
    ...state,
    proposals: state.proposals.map(p => p.id === proposalId ? updated : p),
    auditLog: [...state.auditLog, { id: proposalId, action: "approved", actor: approver, at: now, status: updated.status }]
  };
}

export function executeTreasuryProposal(state, { proposalId, now = Date.now() } = {}) {
  const proposal = state.proposals.find(p => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") throw new RangeError("Pending proposal not found");
  if (proposal.approvals.length < state.config.requiredApprovals) throw new RangeError("Not enough independent approvals");
  if (now < proposal.executeAfter) throw new RangeError("Timelock has not expired");
  if (proposal.amount > state.treasury.balances[proposal.from] + 1e-12) throw new RangeError("Source balance is no longer sufficient");
  const treasury = transferTreasuryFunds(state.treasury, proposal);
  const updated = { ...proposal, status: "executed", executedAt: now };
  return {
    ...state, treasury,
    proposals: state.proposals.map(p => p.id === proposalId ? updated : p),
    auditLog: [...state.auditLog, { id: proposalId, action: "executed", actor: "timelock", at: now, status: "executed" }]
  };
}

export function cancelTreasuryProposal(state, { proposalId, actor, now = Date.now() } = {}) {
  const proposal = state.proposals.find(p => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") throw new RangeError("Pending proposal not found");
  if (!state.config.approvers.includes(actor)) throw new RangeError("Only an authorized approver can cancel");
  const updated = { ...proposal, status: "cancelled", cancelledAt: now, cancelledBy: actor };
  return {
    ...state,
    proposals: state.proposals.map(p => p.id === proposalId ? updated : p),
    auditLog: [...state.auditLog, { id: proposalId, action: "cancelled", actor, at: now, status: "cancelled" }]
  };
}
