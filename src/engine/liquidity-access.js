export const LIQUIDITY_ACCESS_MODES = Object.freeze({
  off: Object.freeze({ label: "Unrestricted", teamOnly: false }),
  "team-only": Object.freeze({ label: "Team wallets only", teamOnly: true })
});

function normalizeWallets(wallets) {
  if (!Array.isArray(wallets)) throw new TypeError("Team wallet allowlist must be an array");
  const normalized = wallets.map(wallet => {
    if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("Team wallet entries must be non-empty strings");
    return wallet.trim();
  });
  if (new Set(normalized).size !== normalized.length) throw new RangeError("Team wallet entries must be unique");
  return normalized;
}

export function createLiquidityAccess(overrides = {}) {
  const mode = overrides.mode ?? "off";
  if (!Object.hasOwn(LIQUIDITY_ACCESS_MODES, mode)) throw new RangeError("Unknown liquidity access mode");
  const teamWallets = normalizeWallets(overrides.teamWallets ?? []);
  return {
    config: { mode, teamWallets },
    auditLog: []
  };
}

export function authorizeLiquidityAction(state, { action, wallet, now = Date.now() } = {}) {
  if (!state || !state.config) throw new TypeError("Liquidity access state is required");
  if (!["create-pool", "add-liquidity", "buy", "sell"].includes(action)) throw new RangeError("Unknown liquidity action");
  if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("A wallet address is required");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");

  const actor = wallet.trim();
  const restrictedAction = action === "create-pool" || action === "add-liquidity";
  const allowed = !state.config.mode || state.config.mode === "off" ||
    !restrictedAction || state.config.teamWallets.includes(actor);
  const reason = allowed
    ? (restrictedAction && state.config.mode === "team-only" ? "Authorized team wallet" : "Action allowed")
    : "Blocked: wallet is not on the project team allowlist";
  const entry = { action, wallet: actor, allowed, reason, at: now };
  return {
    state: { ...state, auditLog: [...state.auditLog, entry] },
    allowed,
    reason,
    entry
  };
}
