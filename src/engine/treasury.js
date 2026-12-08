export const DEFAULT_TREASURY_ALLOCATION = Object.freeze({
  liquidity: 40,
  developers: 20,
  burn: 20,
  reserve: 20
});

const BUCKETS = ["liquidity", "developers", "burn", "reserve"];

export function validateTreasuryAllocation(allocation = DEFAULT_TREASURY_ALLOCATION) {
  if (!allocation || typeof allocation !== "object") throw new TypeError("Treasury allocation must be an object");
  for (const key of BUCKETS) {
    const value = allocation[key];
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new RangeError(`${key} allocation must be between 0 and 100`);
    }
  }
  const total = BUCKETS.reduce((sum, key) => sum + allocation[key], 0);
  if (Math.abs(total - 100) > 1e-9) throw new RangeError("Treasury allocation must total exactly 100%");
  return Object.fromEntries(BUCKETS.map(key => [key, allocation[key]]));
}

export function createTreasury({ visibleFees = 0, hiddenFees = 0, ledger = [], allocation = DEFAULT_TREASURY_ALLOCATION } = {}) {
  const percentages = validateTreasuryAllocation(allocation);
  const ledgerVisibleFees = ledger.reduce((sum, item) => sum + item.visibleFee, 0);
  const ledgerHiddenFees = ledger.reduce((sum, item) => sum + item.hiddenFee, 0);
  const income = ledgerVisibleFees + ledgerHiddenFees;
  const buckets = Object.fromEntries(BUCKETS.map(key => [key, 0]));
  const entries = [];
  let balance = 0;

  for (const item of ledger) {
    const totalFee = item.visibleFee + item.hiddenFee;
    const credited = {};
    let assigned = 0;
    for (let index = 0; index < BUCKETS.length; index++) {
      const key = BUCKETS[index];
      const amount = index === BUCKETS.length - 1
        ? totalFee - assigned
        : totalFee * percentages[key] / 100;
      credited[key] = amount;
      buckets[key] += amount;
      assigned += amount;
    }
    balance += totalFee;
    entries.push({ ...item, totalFee, allocation: credited, balanceAfter: balance });
  }

  return {
    visibleFees: ledgerVisibleFees,
    hiddenFees: ledgerHiddenFees,
    balance,
    allocation: percentages,
    buckets,
    allocatedTotal: Object.values(buckets).reduce((sum, value) => sum + value, 0),
    unallocated: balance - Object.values(buckets).reduce((sum, value) => sum + value, 0),
    ledger: entries
  };
}
