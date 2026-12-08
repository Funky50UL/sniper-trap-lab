export const DEFAULT_STAKING_TIERS = Object.freeze({
  flex: Object.freeze({ label: "Flex", aprBps: 300, lockPeriodMs: 0, earlyExitPenaltyBps: 0, rank: 0, vip: "Member" }),
  silver: Object.freeze({ label: "Silver", aprBps: 600, lockPeriodMs: 30 * 24 * 60 * 60 * 1000, earlyExitPenaltyBps: 500, rank: 1, vip: "Silver" }),
  gold: Object.freeze({ label: "Gold", aprBps: 1000, lockPeriodMs: 90 * 24 * 60 * 60 * 1000, earlyExitPenaltyBps: 1000, rank: 2, vip: "Gold" }),
  diamond: Object.freeze({ label: "Diamond", aprBps: 1500, lockPeriodMs: 180 * 24 * 60 * 60 * 1000, earlyExitPenaltyBps: 1500, rank: 3, vip: "Platinum" })
});

function normalizeTiers(tiers) {
  if (!tiers || typeof tiers !== "object" || Array.isArray(tiers) || !Object.keys(tiers).length) throw new TypeError("At least one staking tier is required");
  const result = {};
  for (const [id, tier] of Object.entries(tiers)) {
    if (!id.trim() || !tier || typeof tier.label !== "string" || !tier.label.trim() ||
        !Number.isFinite(tier.aprBps) || tier.aprBps < 0 || tier.aprBps > 100000 ||
        !Number.isFinite(tier.lockPeriodMs) || tier.lockPeriodMs < 0 ||
        !Number.isFinite(tier.earlyExitPenaltyBps) || tier.earlyExitPenaltyBps < 0 || tier.earlyExitPenaltyBps > 10000 ||
        !Number.isInteger(tier.rank) || tier.rank < 0 || typeof tier.vip !== "string" || !tier.vip.trim()) {
      throw new RangeError("Invalid staking tier configuration");
    }
    result[id] = { ...tier };
  }
  return result;
}

export const STAKING_ACCESS_MODES = Object.freeze({
  off: Object.freeze({ label: "Staking disabled" }),
  "team-only": Object.freeze({ label: "Team controls periods; all wallets may stake while open" })
});

function normalizeWallets(wallets) {
  if (!Array.isArray(wallets)) throw new TypeError("Team wallet allowlist must be an array");
  const result = wallets.map(wallet => {
    if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("Team wallet entries must be non-empty strings");
    return wallet.trim();
  });
  if (new Set(result).size !== result.length) throw new RangeError("Team wallet entries must be unique");
  return result;
}

function normalizeBalances(balances) {
  if (!balances || typeof balances !== "object" || Array.isArray(balances)) throw new TypeError("Token balances must be an object");
  const result = {};
  for (const [wallet, tokens] of Object.entries(balances)) {
    if (!tokens || typeof tokens !== "object" || Array.isArray(tokens)) throw new TypeError("Invalid wallet token balances");
    result[wallet] = {};
    for (const [tokenId, amount] of Object.entries(tokens)) {
      if (!tokenId.trim() || !Number.isFinite(amount) || amount < 0) throw new RangeError("Token balances must be non-negative finite numbers");
      result[wallet][tokenId] = amount;
    }
  }
  return result;
}

export function createStakingAccess({ mode = "off", teamWallets = [], balances = {}, lockPeriodMs = 0, tiers = DEFAULT_STAKING_TIERS } = {}) {
  if (!Object.hasOwn(STAKING_ACCESS_MODES, mode)) throw new RangeError("Unknown staking access mode");
  if (!Number.isFinite(lockPeriodMs) || lockPeriodMs < 0) throw new RangeError("Lock period must be a non-negative number of milliseconds");
  return {
    config: { mode, teamWallets: normalizeWallets(teamWallets), lockPeriodMs, tiers: normalizeTiers(tiers) },
    period: { status: "closed", openedAt: null, closedAt: null },
    balances: normalizeBalances(balances),
    staked: {},
    totalStaked: {},
    positions: [],
    nextPositionId: 1,
    auditLog: []
  };
}

export function setStakingPeriod(state, { action, wallet, now = Date.now() } = {}) {
  if (!state?.config || !state?.period) throw new TypeError("Staking access state is required");
  if (!["open", "close"].includes(action)) throw new RangeError("Unknown staking period action");
  if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("A team wallet is required");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const actor = wallet.trim();
  const allowed = state.config.mode === "team-only" && state.config.teamWallets.includes(actor);
  const already = action === "open" ? state.period.status === "open" : state.period.status === "closed";
  const reason = state.config.mode === "off" ? "Staking is disabled"
    : !allowed ? "Only allowlisted team wallets may manage staking periods"
    : already ? "Staking period is already " + state.period.status
    : "Staking period " + (action === "open" ? "opened" : "closed");
  const entry = { action: "period-" + action, wallet: actor, allowed: allowed && !already, reason, at: now };
  if (!entry.allowed) return { state: { ...state, auditLog: [...state.auditLog, entry] }, allowed: false, reason, entry };
  const period = action === "open"
    ? { status: "open", openedAt: now, closedAt: null }
    : { ...state.period, status: "closed", closedAt: now };
  return { state: { ...state, period, auditLog: [...state.auditLog, entry] }, allowed: true, reason, entry };
}

export function submitStake(state, { wallet, tokenId, amount, tierId = null, now = Date.now() } = {}) {
  if (!state?.config || !state?.balances) throw new TypeError("Staking access state is required");
  if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("A wallet is required");
  if (typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("A token ID is required");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Stake amount must be positive and finite");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const actor = wallet.trim(), token = tokenId.trim();
  const selectedTierId = tierId ?? "custom";
  const tier = tierId === null
    ? { label: "Custom", aprBps: null, lockPeriodMs: state.config.lockPeriodMs ?? 0, earlyExitPenaltyBps: 0, rank: 0, vip: "Member" }
    : state.config.tiers?.[tierId];
  if (!tier) throw new RangeError("Unknown staking tier");
  const balance = state.balances[actor]?.[token] ?? 0;
  const allowed = state.config.mode === "team-only" && state.period.status === "open" && balance + 1e-12 >= amount;
  const reason = state.config.mode === "off" ? "Staking is disabled"
    : state.period.status !== "open" ? "Staking period is closed"
    : balance + 1e-12 < amount ? "Insufficient simulated token balance"
    : "Stake accepted";
  const entry = { action: "stake", wallet: actor, tokenId: token, tierId: selectedTierId, amount, allowed, reason, at: now };
  if (!allowed) return { state: { ...state, auditLog: [...state.auditLog, entry] }, allowed, reason, entry };
  const balances = { ...state.balances, [actor]: { ...state.balances[actor], [token]: Math.max(0, balance - amount) } };
  const walletStakes = { ...(state.staked[actor] ?? {}), [token]: (state.staked[actor]?.[token] ?? 0) + amount };
  const position = { id: state.nextPositionId ?? 1, wallet: actor, tokenId: token, tierId: selectedTierId, tierLabel: tier.label, vip: tier.vip, rank: tier.rank, aprBps: tier.aprBps, earlyExitPenaltyBps: tier.earlyExitPenaltyBps, principal: amount, startedAt: now, lockUntil: now + tier.lockPeriodMs, closedAt: null, claimedReward: 0 };
  const nextState = {
    ...state, balances, staked: { ...state.staked, [actor]: walletStakes },
    totalStaked: { ...state.totalStaked, [token]: (state.totalStaked[token] ?? 0) + amount },
    positions: [...(state.positions ?? []), position], nextPositionId: position.id + 1,
    auditLog: [...state.auditLog, entry]
  };
  return { state: nextState, allowed: true, reason, entry };
}

// Withdrawals remain available even after the period closes or new staking is disabled.
export function withdrawStake(state, { wallet, tokenId, amount, now = Date.now() } = {}) {
  if (!state?.staked) throw new TypeError("Staking access state is required");
  if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("A wallet is required");
  if (typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("A token ID is required");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Withdrawal amount must be positive and finite");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const actor = wallet.trim(), token = tokenId.trim();
  const staked = state.staked[actor]?.[token] ?? 0;
  const eligiblePositions = (state.positions ?? []).filter(position => position.wallet === actor && position.tokenId === token && position.closedAt === null && now >= position.lockUntil);
  const eligible = eligiblePositions.reduce((sum, position) => sum + position.principal, 0);
  const allowed = eligible + 1e-12 >= amount;
  const reason = allowed ? "Withdrawal accepted" : staked + 1e-12 < amount ? "Insufficient staked balance" : "Stake is still locked";
  const entry = { action: "withdraw", wallet: actor, tokenId: token, amount, allowed, reason, at: now };
  if (!allowed) return { state: { ...state, auditLog: [...state.auditLog, entry] }, allowed, reason, entry };
  let remaining = amount;
  const positions = (state.positions ?? []).map(position => {
    if (position.wallet !== actor || position.tokenId !== token || position.closedAt !== null || now < position.lockUntil || remaining <= 0) return position;
    const taken = Math.min(position.principal, remaining);
    remaining -= taken;
    return { ...position, principal: position.principal - taken, closedAt: position.principal - taken <= 1e-12 ? now : position.closedAt };
  });
  let toRecord = amount;
  const closedTranches = [];
  for (const position of eligiblePositions) {
    if (toRecord <= 0) break;
    const taken = Math.min(position.principal, toRecord);
    closedTranches.push({ ...position, id: (state.nextPositionId ?? 1) + closedTranches.length, principal: taken, closedAt: now });
    toRecord -= taken;
  }
  return {
    state: {
      ...state, positions: positions.concat(closedTranches), nextPositionId: (state.nextPositionId ?? 1) + closedTranches.length,
      staked: { ...state.staked, [actor]: { ...state.staked[actor], [token]: Math.max(0, staked - amount) } },
      balances: { ...state.balances, [actor]: { ...(state.balances[actor] ?? {}), [token]: (state.balances[actor]?.[token] ?? 0) + amount } },
      totalStaked: { ...state.totalStaked, [token]: Math.max(0, (state.totalStaked[token] ?? 0) - amount) },
      auditLog: [...state.auditLog, entry]
    }, allowed: true, reason, entry
  };
}

export function earlyExitStake(state, { wallet, tokenId, amount, now = Date.now() } = {}) {
  if (!state?.staked || !Array.isArray(state.positions)) throw new TypeError("Staking access state is required");
  if (typeof wallet !== "string" || !wallet.trim() || typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("Wallet and token ID are required");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Early exit amount must be positive and finite");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const actor = wallet.trim(), token = tokenId.trim();
  const locked = state.positions.filter(position => position.wallet === actor && position.tokenId === token && position.closedAt === null && now < position.lockUntil);
  const eligible = locked.reduce((sum, position) => sum + position.principal, 0);
  if (eligible + 1e-12 < amount) {
    const entry = { action: "early-exit", wallet: actor, tokenId: token, amount, penalty: 0, returned: 0, allowed: false, reason: "Insufficient still-locked principal for early exit", at: now };
    return { state: { ...state, auditLog: [...state.auditLog, entry] }, allowed: false, reason: entry.reason, entry };
  }
  let remaining = amount, penalty = 0;
  const positions = state.positions.map(position => {
    if (!locked.some(item => item.id === position.id) || remaining <= 1e-12) return position;
    const taken = Math.min(position.principal, remaining);
    remaining -= taken;
    penalty += taken * position.earlyExitPenaltyBps / 10000;
    return { ...position, principal: position.principal - taken };
  });
  let toClose = amount;
  const closedTranches = [];
  for (const position of locked) {
    if (toClose <= 1e-12) break;
    const taken = Math.min(position.principal, toClose);
    closedTranches.push({ ...position, id: (state.nextPositionId ?? 1) + closedTranches.length, principal: taken, closedAt: now });
    toClose -= taken;
  }
  const returned = Math.max(0, amount - penalty);
  const entry = { action: "early-exit", wallet: actor, tokenId: token, amount, penalty, returned, allowed: true, reason: "Early exit accepted; penalty withheld", at: now };
  return {
    state: {
      ...state,
      positions: positions.concat(closedTranches),
      nextPositionId: (state.nextPositionId ?? 1) + closedTranches.length,
      staked: { ...state.staked, [actor]: { ...state.staked[actor], [token]: Math.max(0, (state.staked[actor]?.[token] ?? 0) - amount) } },
      balances: { ...state.balances, [actor]: { ...(state.balances[actor] ?? {}), [token]: (state.balances[actor]?.[token] ?? 0) + returned } },
      totalStaked: { ...state.totalStaked, [token]: Math.max(0, (state.totalStaked[token] ?? 0) - amount) },
      penaltiesByToken: { ...(state.penaltiesByToken ?? {}), [token]: (state.penaltiesByToken?.[token] ?? 0) + penalty },
      auditLog: [...state.auditLog, entry]
    },
    allowed: true, reason: entry.reason, entry
  };
}

export function getStakingVipStatus(state, wallet) {
  if (!state?.positions || typeof wallet !== "string" || !wallet.trim()) return { level: "Member", rank: 0, activePositions: 0 };
  const active = state.positions.filter(position => position.wallet === wallet.trim() && position.closedAt === null && position.principal > 0);
  const highest = active.reduce((best, position) => (position.rank ?? 0) > best.rank ? { level: position.vip ?? "Member", rank: position.rank ?? 0 } : best, { level: "Member", rank: 0 });
  return { ...highest, activePositions: active.length };
}
