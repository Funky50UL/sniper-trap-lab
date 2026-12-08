import { activateSealedNft } from "./nft-registry.js";

function requireText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}

function getCrypto() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error("Web Crypto is required for CODE LOCK hashing in this environment");
  }
  return globalThis.crypto;
}

function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function digestCode(salt, code) {
  const data = new TextEncoder().encode(salt + ":" + code);
  const digest = await getCrypto().subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(digest));
}

function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

function createSalt() {
  const bytes = new Uint8Array(16);
  getCrypto().getRandomValues(bytes);
  return toHex(bytes);
}

export function createCodeLockState() {
  return { locks: {}, nextLockId: 1, auditLog: [] };
}

export async function issueCodeLock(state, {
  nftId, questId, code, issuedTo = null, expiresAt = null, maxRedemptions = 1,
  requiredAchievements = [], now = Date.now()
} = {}) {
  if (!state?.locks) throw new TypeError("CODE LOCK state is required");
  const target = requireText(nftId, "NFT ID");
  const quest = requireText(questId, "Quest ID");
  const secret = requireText(code, "Unlock code");
  if (secret.length < 8) throw new RangeError("Unlock codes must contain at least 8 characters");
  if (issuedTo !== null) issuedTo = requireText(issuedTo, "Recipient ID");
  if (expiresAt !== null && (!Number.isFinite(expiresAt) || expiresAt <= now)) throw new RangeError("Expiry must be a future timestamp or null");
  if (!Number.isInteger(maxRedemptions) || maxRedemptions < 1) throw new RangeError("Max redemptions must be a positive integer");
  if (!Array.isArray(requiredAchievements) || requiredAchievements.some(item => typeof item !== "string" || !item.trim())) {
    throw new TypeError("Required achievements must be an array of non-empty strings");
  }
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const id = "lock_" + String(state.nextLockId).padStart(6, "0");
  const salt = createSalt();
  const codeDigest = await digestCode(salt, secret);
  const lock = {
    id, nftId: target, questId: quest, salt, codeDigest, issuedTo, expiresAt,
    maxRedemptions, redemptionCount: 0, requiredAchievements: [...new Set(requiredAchievements)],
    status: "ACTIVE", createdAt: now
  };
  return {
    state: {
      ...state, locks: { ...state.locks, [id]: lock }, nextLockId: state.nextLockId + 1,
      auditLog: [...state.auditLog, { action: "lock-issued", lockId: id, nftId: target, questId: quest, issuedTo, at: now }]
    },
    lock: { ...lock, salt: undefined, codeDigest: undefined }
  };
}

export async function redeemCodeLock({ registry, codeLockState, lockId, code, actorId, completedAchievements = [], now = Date.now() } = {}) {
  if (!registry?.nfts || !codeLockState?.locks) throw new TypeError("NFT registry and CODE LOCK state are required");
  const id = requireText(lockId, "Lock ID");
  const secret = requireText(code, "Unlock code");
  const actor = requireText(actorId, "Actor ID");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  if (!Array.isArray(completedAchievements)) throw new TypeError("Completed achievements must be an array");
  const lock = codeLockState.locks[id];
  const reject = reason => {
    const entry = { action: "lock-rejected", lockId: id, actorId: actor, reason, at: now };
    return {
      allowed: false, reason, registry,
      codeLockState: { ...codeLockState, auditLog: [...codeLockState.auditLog, entry] },
      entry
    };
  };
  if (!lock) return reject("Unknown code lock");
  if (lock.status !== "ACTIVE") return reject("Code lock is not active");
  if (lock.expiresAt !== null && now >= lock.expiresAt) {
    const expired = { ...lock, status: "EXPIRED" };
    const entry = { action: "lock-rejected", lockId: id, actorId: actor, reason: "Code lock expired", at: now };
    return {
      allowed: false, reason: entry.reason, registry,
      codeLockState: { ...codeLockState, locks: { ...codeLockState.locks, [id]: expired }, auditLog: [...codeLockState.auditLog, entry] },
      entry
    };
  }
  if (lock.redemptionCount >= lock.maxRedemptions) return reject("Code lock redemption limit reached");
  if (lock.issuedTo !== null && lock.issuedTo !== actor) return reject("Code lock is assigned to another participant");
  const nft = registry.nfts[lock.nftId];
  if (!nft || nft.status !== "SEALED") return reject("Target NFT is unavailable or already unlocked");
  if (nft.ownerId !== actor) return reject("Only the NFT owner may redeem this code");
  const achievements = new Set(completedAchievements);
  const missing = lock.requiredAchievements.filter(item => !achievements.has(item));
  if (missing.length) return reject("Missing required quest achievements: " + missing.join(", "));
  const suppliedDigest = await digestCode(lock.salt, secret);
  if (!constantTimeEqual(suppliedDigest, lock.codeDigest)) return reject("Invalid unlock code");
  const nextRegistry = activateSealedNft(registry, { nftId: lock.nftId, ownerId: actor, lockId: id, now });
  const redemptionCount = lock.redemptionCount + 1;
  const updatedLock = { ...lock, redemptionCount, status: redemptionCount >= lock.maxRedemptions ? "EXHAUSTED" : "ACTIVE" };
  const entry = { action: "lock-redeemed", lockId: id, nftId: lock.nftId, actorId: actor, questId: lock.questId, at: now };
  return {
    allowed: true, reason: "NFT unlocked", registry: nextRegistry,
    codeLockState: {
      ...codeLockState, locks: { ...codeLockState.locks, [id]: updatedLock },
      auditLog: [...codeLockState.auditLog, entry]
    },
    entry
  };
}
