export const TOKEN_BURN_ACCESS_MODES = Object.freeze({
  off: Object.freeze({ label: "Burn disabled" }),
  "team-only": Object.freeze({ label: "Team wallets only" })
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

function normalizeBalances(balances) {
  if (!balances || typeof balances !== "object" || Array.isArray(balances)) throw new TypeError("Token balances must be an object");
  const result = {};
  for (const [wallet, tokens] of Object.entries(balances)) {
    if (!wallet.trim() || !tokens || typeof tokens !== "object" || Array.isArray(tokens)) throw new TypeError("Invalid wallet token balances");
    result[wallet] = {};
    for (const [tokenId, amount] of Object.entries(tokens)) {
      if (!tokenId.trim() || !Number.isFinite(amount) || amount < 0) throw new RangeError("Token balances must be non-negative finite numbers");
      result[wallet][tokenId] = amount;
    }
  }
  return result;
}

export function createTokenBurnPolicy({ mode = "off", teamWallets = [], balances = {} } = {}) {
  if (!Object.hasOwn(TOKEN_BURN_ACCESS_MODES, mode)) throw new RangeError("Unknown token burn access mode");
  const normalizedBalances = normalizeBalances(balances);
  const totalSupply = {};
  for (const tokens of Object.values(normalizedBalances)) {
    for (const [tokenId, amount] of Object.entries(tokens)) totalSupply[tokenId] = (totalSupply[tokenId] ?? 0) + amount;
  }
  return {
    config: { mode, teamWallets: normalizeWallets(teamWallets) },
    balances: normalizedBalances,
    totalSupply,
    burnedAmount: {},
    auditLog: []
  };
}

export function submitTokenBurn(state, { wallet, tokenId, amount, now = Date.now() } = {}) {
  if (!state || !state.config || !state.balances) throw new TypeError("Token burn policy state is required");
  if (typeof wallet !== "string" || !wallet.trim()) throw new TypeError("A wallet address is required");
  if (typeof tokenId !== "string" || !tokenId.trim()) throw new TypeError("A token ID is required");
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("Burn amount must be positive and finite");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");

  const actor = wallet.trim();
  const token = tokenId.trim();
  const balance = state.balances[actor]?.[token] ?? 0;
  const authorized = state.config.mode === "team-only" && state.config.teamWallets.includes(actor);
  let allowed = authorized && balance + 1e-12 >= amount;
  let reason = state.config.mode === "off"
    ? "Blocked: token burning is disabled"
    : !authorized
      ? "Blocked: wallet is not on the project team allowlist"
      : balance + 1e-12 < amount
        ? "Blocked: insufficient simulated token balance"
        : "Token burn accepted";
  const entry = { action: "burn", wallet: actor, tokenId: token, amount, allowed, reason, at: now };
  if (!allowed) return { state: { ...state, auditLog: [...state.auditLog, entry] }, allowed, reason, entry };

  const balances = {
    ...state.balances,
    [actor]: { ...state.balances[actor], [token]: Math.max(0, balance - amount) }
  };
  const nextState = {
    ...state,
    balances,
    totalSupply: { ...state.totalSupply, [token]: Math.max(0, (state.totalSupply[token] ?? 0) - amount) },
    burnedAmount: { ...state.burnedAmount, [token]: (state.burnedAmount[token] ?? 0) + amount },
    auditLog: [...state.auditLog, entry]
  };
  return { state: nextState, allowed, reason, entry };
}
