import { createTreasuryManager, transferTreasuryFunds, TREASURY_BUCKETS } from "./treasury-manager.js";

export const GOVERNANCE_MODES = Object.freeze({
  off: Object.freeze({ requiredApprovals: 0, approvers: [] }),
  "2of3": Object.freeze({ requiredApprovals: 2, approvers: ["guardian-1", "guardian-2", "guardian-3"] }),
  "3of5": Object.freeze({ requiredApprovals: 3, approvers: ["guardian-1", "guardian-2", "guardian-3", "guardian-4", "guardian-5"] }),
  "4of5": Object.freeze({ requiredApprovals: 4, approvers: ["guardian-1", "guardian-2", "guardian-3", "guardian-4", "guardian-5"] })
});

export const DEFAULT_GOVERNANCE = Object.freeze({
  mode: "2of3",
  largeTransferPercent: 10,
  delayMs: 72 * 60 * 60 * 1000,
  ...GOVERNANCE_MODES["2of3"]
});

function validateConfig(config) {
  if (!Object.hasOwn(GOVERNANCE_MODES, config.mode)) throw new RangeError("Unknown governance mode");
  if (!Number.isFinite(config.largeTransferPercent) || config.largeTransferPercent <= 0 || config.largeTransferPercent > 100) {
    throw new RangeError("Large transfer threshold must be in (0, 100]");
  }
  if (!Number.isFinite(config.delayMs) || config.delayMs < 0) throw new RangeError("Timelock delay must be non-negative");
  if (!Number.isInteger(config.requiredApprovals) || config.requiredApprovals < 0) throw new RangeError("Approval count must be a non-negative integer");
  if (!Array.isArray(config.approvers) || new Set(config.approvers).size !== config.approvers.length ||
      config.approvers.some(id => typeof id !== "string" || !id.trim())) {
    throw new RangeError("Approver IDs must be unique non-empty strings");
  }
  const preset = GOVERNANCE_MODES[config.mode];
  if (config.requiredApprovals !== preset.requiredApprovals ||
      JSON.stringify(config.approvers) !== JSON.stringify(preset.approvers)) {
    throw new RangeError("Approval quorum must match the selected governance mode");
  }
  return config;
}

export function createTreasuryGovernance(initialBalances = {}, overrides = {}) {
  const mode = overrides.mode ?? DEFAULT_GOVERNANCE.mode;
  const preset = GOVERNANCE_MODES[mode];
  if (!preset) throw new RangeError("Unknown governance mode");
  const config = validateConfig({
    ...DEFAULT_GOVERNANCE,
    ...overrides,
    mode,
    requiredApprovals: overrides.requiredApprovals ?? preset.requiredApprovals,
    approvers: overrides.approvers ?? preset.approvers
  });
  const treasury = createTreasuryManager(initialBalances);
  return {
    treasury,
    config: { ...config, approvers: [...config.approvers] },
    proposals: [],
    auditLog: [],
    stakingRewardReserves: {}
  };
}

function availableBalance(state, bucket) {
  const reserved = state.proposals
    .filter(p => p.status === "pending" && p.from === bucket)
    .reduce((sum, p) => sum + p.amount, 0);
  return state.treasury.balances[bucket] - reserved;
}

export function submitGovernedTransfer(state, { from, to, amount, tokenId, proposer = "treasurer", now = Date.now() } = {}) {
  if (!state || !state.treasury) throw new TypeError("Governance state is required");
  if (!TREASURY_BUCKETS.includes(from) || !TREASURY_BUCKETS.includes(to)) throw new RangeError("Unknown treasury bucket");
  const rewardTokenId = to === "stakingRewards" ? (typeof tokenId === "string" ? tokenId.trim() : "") : null;
  if (to === "stakingRewards" && from !== "reserve") throw new RangeError("Staking rewards can only be funded from the reserve bucket");
  if (from === "stakingRewards") throw new RangeError("Staking reward funds can only leave through a reward claim");
  if (to === "stakingRewards" && !rewardTokenId) throw new TypeError("A token ID is required when funding staking rewards");
  if (from === to) throw new RangeError("Source and destination must be different");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Transfer amount must be positive and finite");
  if (typeof proposer !== "string" || !proposer.trim()) throw new TypeError("A proposer ID is required");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  if (amount > availableBalance(state, from) + 1e-12) throw new RangeError("Insufficient unreserved source balance");

  const largeThreshold = state.treasury.total * state.config.largeTransferPercent / 100;
  const isLarge = amount >= largeThreshold && largeThreshold > 0;
  const id = state.proposals.length + 1;
  if (!isLarge || state.config.mode === "off") {
    const treasury = transferTreasuryFunds(state.treasury, { from, to, amount });
    const proposal = { id, from, to, amount, tokenId: rewardTokenId, proposer, status: "executed", large: isLarge, approvals: [], requestedAt: now, executedAt: now, executeAfter: now };
    const action = isLarge ? "multisig-disabled-transfer" : "immediate-transfer";
    return {
      ...state, treasury,
      stakingRewardReserves: to === "stakingRewards" ? { ...state.stakingRewardReserves, [rewardTokenId]: (state.stakingRewardReserves[rewardTokenId] ?? 0) + amount } : state.stakingRewardReserves,
      proposals: [...state.proposals, proposal],
      auditLog: [...state.auditLog, { id, action, actor: proposer, at: now, status: "executed" }]
    };
  }

  const proposal = {
    id, from, to, amount, tokenId: rewardTokenId, proposer, status: "pending", large: true,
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
    stakingRewardReserves: proposal.to === "stakingRewards" ? { ...state.stakingRewardReserves, [proposal.tokenId]: (state.stakingRewardReserves[proposal.tokenId] ?? 0) + proposal.amount } : state.stakingRewardReserves,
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

export function recordStakingRewardPayout(state, { tokenId, amount, now = Date.now() } = {}) {
  if (!state?.treasury || !state?.stakingRewardReserves) throw new TypeError("Treasury governance state is required");
  if (typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("A reward token ID is required");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Reward payout must be positive and finite");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const token = tokenId.trim();
  const reserve = state.stakingRewardReserves[token] ?? 0;
  if (amount > reserve + 1e-12) throw new RangeError("Insufficient governed staking reward reserve");
  const pool = state.treasury.balances.stakingRewards ?? 0;
  if (amount > pool + 1e-12) throw new RangeError("Insufficient staking rewards treasury bucket");
  const balances = { ...state.treasury.balances, stakingRewards: Math.max(0, pool - amount) };
  const entry = { id: state.treasury.ledger.length + 1, action: "staking-reward-payout", from: "stakingRewards", to: "paid", tokenId: token, amount, balancesAfter: balances, totalAfter: state.treasury.total - amount, at: now };
  return {
    ...state,
    treasury: { balances, total: entry.totalAfter, ledger: [...state.treasury.ledger, entry] },
    stakingRewardReserves: { ...state.stakingRewardReserves, [token]: Math.max(0, reserve - amount) },
    auditLog: [...state.auditLog, { action: "staking-reward-payout", tokenId: token, amount, at: now, status: "paid" }]
  };
}
