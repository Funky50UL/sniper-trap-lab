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

export function createStakingAccess({ mode = "off", teamWallets = [], balances = {}, lockPeriodMs = 0 } = {}) {
  if (!Object.hasOwn(STAKING_ACCESS_MODES, mode)) throw new RangeError("Unknown staking access mode");
  if (!Number.isFinite(lockPeriodMs) || lockPeriodMs < 0) throw new RangeError("Lock period must be a non-negative number of milliseconds");
  return {
    config: { mode, teamWallets: normalizeWallets(teamWallets), lockPeriodMs },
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

export function submitStake(state, { wallet, tokenId, amount, now = Date.now() } = {}) {
  if (!state?.config || !state?.balances) throw new TypeError("Staking access state is required");
  if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("A wallet is required");
  if (typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("A token ID is required");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Stake amount must be positive and finite");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const actor = wallet.trim(), token = tokenId.trim();
  const balance = state.balances[actor]?.[token] ?? 0;
  const allowed = state.config.mode === "team-only" && state.period.status === "open" && balance + 1e-12 >= amount;
  const reason = state.config.mode === "off" ? "Staking is disabled"
    : state.period.status !== "open" ? "Staking period is closed"
    : balance + 1e-12 < amount ? "Insufficient simulated token balance"
    : "Stake accepted";
  const entry = { action: "stake", wallet: actor, tokenId: token, amount, allowed, reason, at: now };
  if (!allowed) return { state: { ...state, auditLog: [...state.auditLog, entry] }, allowed, reason, entry };
  const balances = { ...state.balances, [actor]: { ...state.balances[actor], [token]: Math.max(0, balance - amount) } };
  const walletStakes = { ...(state.staked[actor] ?? {}), [token]: (state.staked[actor]?.[token] ?? 0) + amount };
  const position = { id: state.nextPositionId ?? 1, wallet: actor, tokenId: token, principal: amount, startedAt: now, lockUntil: now + (state.config.lockPeriodMs ?? 0), closedAt: null, claimedReward: 0 };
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
