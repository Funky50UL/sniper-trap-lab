export function scoreBehavior(events) {
  if (!Array.isArray(events) || events.length === 0) return { score: 0, signals: [] };
  const signals = [];
  const byWallet = new Map();
  for (const e of events) {
    const list = byWallet.get(e.walletId) ?? [];
    list.push(e);
    byWallet.set(e.walletId, list);
  }
  const total = events.length;
  const fast = events.filter(e => e.delayMs <= 250).length / total;
  const clustered = [...byWallet.values()].filter(list => list.length >= 3).length;
  const concentration = clustered / Math.max(1, byWallet.size);
  const repeated = [...byWallet.values()].filter(list => list.length > 1).length / Math.max(1, byWallet.size);

  if (fast > 0.6) signals.push("high share of near-launch actions");
  if (concentration > 0.25) signals.push("repeated activity concentrated in a subset of wallets");
  if (repeated > 0.5) signals.push("many wallets submit multiple actions");

  const score = Math.round(Math.min(100, fast * 45 + concentration * 30 + repeated * 25));
  return { score, signals };
}
