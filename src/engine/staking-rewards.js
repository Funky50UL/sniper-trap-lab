const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export function createStakingRewards({ aprBps = 500, lockPeriodMs = 7 * 24 * 60 * 60 * 1000, reserveByToken = {} } = {}) {
  if (!Number.isFinite(aprBps) || aprBps < 0 || aprBps > 100000) throw new RangeError("APR must be between 0 and 100000 basis points");
  if (!Number.isFinite(lockPeriodMs) || lockPeriodMs < 0) throw new RangeError("Lock period must be a non-negative number of milliseconds");
  if (!reserveByToken || typeof reserveByToken !== "object" || Array.isArray(reserveByToken)) throw new TypeError("Reward reserves must be an object");
  const reserves = {};
  for (const [tokenId, amount] of Object.entries(reserveByToken)) {
    if (!tokenId.trim() || !Number.isFinite(amount) || amount < 0) throw new RangeError("Reward reserve amounts must be non-negative finite numbers");
    reserves[tokenId] = amount;
  }
  return { aprBps, lockPeriodMs, reserveByToken: reserves, paidByToken: {}, auditLog: [] };
}

export function previewStakingReward(stakingState, rewardsState, { wallet, tokenId, now = Date.now() } = {}) {
  if (!stakingState?.positions || !rewardsState?.reserveByToken) throw new TypeError("Staking and reward states are required");
  if (typeof wallet !== "string" || !wallet.trim() || typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("Wallet and token ID are required");
  if (!Number.isFinite(now)) throw new TypeError("A finite timestamp is required");
  const reward = stakingState.positions
    .filter(position => position.wallet === wallet.trim() && position.tokenId === tokenId.trim())
    .reduce((sum, position) => {
      const end = position.closedAt === null ? now : Math.min(now, position.closedAt);
      const elapsed = Math.max(0, end - position.startedAt);
      const accrued = position.principal * ((position.aprBps ?? rewardsState.aprBps) / 10000) * (elapsed / YEAR_MS);
      return sum + Math.max(0, accrued - position.claimedReward);
    }, 0);
  return { accrued: reward, reserve: rewardsState.reserveByToken[tokenId.trim()] ?? 0 };
}

export function claimStakingRewards(stakingState, rewardsState, { wallet, tokenId, now = Date.now() } = {}) {
  const preview = previewStakingReward(stakingState, rewardsState, { wallet, tokenId, now });
  const actor = wallet.trim(), token = tokenId.trim();
  const available = preview.reserve;
  const allowed = preview.accrued > 0 && preview.accrued <= available + 1e-12;
  const reason = preview.accrued <= 0 ? "No unclaimed rewards are available"
    : preview.accrued > available + 1e-12 ? "Insufficient reward reserve"
    : "Rewards claimed";
  const entry = { action: "claim-rewards", wallet: actor, tokenId: token, amount: allowed ? preview.accrued : 0, allowed, reason, at: now };
  if (!allowed) return { stakingState: { ...stakingState, auditLog: [...stakingState.auditLog, entry] }, rewardsState: { ...rewardsState, auditLog: [...rewardsState.auditLog, entry] }, allowed, reason, entry };
  const positions = stakingState.positions.map(position => {
    if (position.wallet !== actor || position.tokenId !== token) return position;
    const end = position.closedAt === null ? now : Math.min(now, position.closedAt);
    const accrued = position.principal * ((position.aprBps ?? rewardsState.aprBps) / 10000) * (Math.max(0, end - position.startedAt) / YEAR_MS);
    return { ...position, claimedReward: Math.max(position.claimedReward, accrued) };
  });
  const nextStaking = {
    ...stakingState, positions,
    balances: { ...stakingState.balances, [actor]: { ...(stakingState.balances[actor] ?? {}), [token]: (stakingState.balances[actor]?.[token] ?? 0) + preview.accrued } },
    auditLog: [...stakingState.auditLog, entry]
  };
  const nextRewards = {
    ...rewardsState,
    reserveByToken: { ...rewardsState.reserveByToken, [token]: Math.max(0, available - preview.accrued) },
    paidByToken: { ...rewardsState.paidByToken, [token]: (rewardsState.paidByToken[token] ?? 0) + preview.accrued },
    auditLog: [...rewardsState.auditLog, entry]
  };
  return { stakingState: nextStaking, rewardsState: nextRewards, allowed: true, reason, entry };
}
