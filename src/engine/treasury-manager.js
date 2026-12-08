const BUCKETS = Object.freeze(["liquidity", "developers", "burn", "reserve", "stakingRewards"]);

function validateBalances(balances) {
  if (!balances || typeof balances !== "object") throw new TypeError("Treasury balances are required");
  const normalized = {};
  for (const bucket of BUCKETS) {
    const value = balances[bucket];
    if (!Number.isFinite(value) || value < 0) throw new RangeError(`Invalid ${bucket} balance`);
    normalized[bucket] = value;
  }
  return normalized;
}

export function createTreasuryManager(initialBalances = {}) {
  const balances = validateBalances(Object.fromEntries(BUCKETS.map(key => [key, initialBalances[key] ?? 0])));
  return {
    balances,
    total: BUCKETS.reduce((sum, key) => sum + balances[key], 0),
    ledger: []
  };
}

export function transferTreasuryFunds(manager, { from, to, amount } = {}) {
  if (!manager || typeof manager !== "object") throw new TypeError("Treasury manager state is required");
  if (!BUCKETS.includes(from) || !BUCKETS.includes(to)) throw new RangeError("Unknown treasury bucket");
  if (from === "stakingRewards") throw new RangeError("Staking reward funds can only leave through an audited reward claim");
  if (to === "stakingRewards" && from !== "reserve") throw new RangeError("Staking reward funds must come from the reserve bucket");
  if (from === to) throw new RangeError("Source and destination must be different");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Transfer amount must be positive and finite");

  const balances = validateBalances(manager.balances);
  if (amount > balances[from] + 1e-12) throw new RangeError("Insufficient source bucket balance");
  const nextBalances = { ...balances };
  nextBalances[from] = Math.max(0, nextBalances[from] - amount);
  nextBalances[to] += amount;

  const id = manager.ledger.length + 1;
  const entry = {
    id, from, to, amount,
    balancesAfter: { ...nextBalances },
    totalAfter: BUCKETS.reduce((sum, key) => sum + nextBalances[key], 0)
  };
  return {
    balances: nextBalances,
    total: entry.totalAfter,
    ledger: [...manager.ledger, entry]
  };
}

export const TREASURY_BUCKETS = BUCKETS;
