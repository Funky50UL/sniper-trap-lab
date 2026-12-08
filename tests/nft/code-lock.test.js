import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { createNftRegistry, registerNftTemplate, mintSealedNft, getNft } from "../../src/engine/nft-registry.js";
import { createCodeLockState, issueCodeLock, redeemCodeLock } from "../../src/engine/code-lock.js";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

function setup() {
  const registry = createNftRegistry({
    teamWallets: ["team-1"],
    templates: [
      { id: "community-pass", name: "Community Pass", class: "COMMUNITY", maxSupply: 2, attributes: { origin: "quest" } },
      { id: "team-key", name: "Team Key", class: "TEAM" }
    ]
  });
  const minted = mintSealedNft(registry, { templateId: "community-pass", ownerId: "user-1", now: 10 });
  return { registry: minted.state, nft: minted.nft, locks: createCodeLockState() };
}

test("registry registers templates and mints sealed NFTs", () => {
  let registry = createNftRegistry();
  registry = registerNftTemplate(registry, { id: "badge", class: "COMMUNITY" });
  const minted = mintSealedNft(registry, { templateId: "badge", ownerId: "user", now: 1 });
  assert.equal(minted.nft.status, "SEALED");
  assert.equal(minted.nft.class, "COMMUNITY");
  assert.equal(getNft(minted.state, minted.nft.id).ownerId, "user");
});

test("Team Vault NFT minting is restricted to allowlisted wallets", () => {
  const registry = createNftRegistry({ teamWallets: ["team"], templates: [{ id: "team-item", class: "TEAM" }] });
  assert.throws(() => mintSealedNft(registry, { templateId: "team-item", ownerId: "community-user" }), /allowlisted/);
  assert.equal(mintSealedNft(registry, { templateId: "team-item", ownerId: "team" }).nft.class, "TEAM");
});

test("registry rejects duplicate templates, unknown classes and max supply overflow", () => {
  const registry = createNftRegistry({ templates: [{ id: "limited", class: "COMMUNITY", maxSupply: 1 }] });
  assert.throws(() => registerNftTemplate(registry, { id: "limited", class: "COMMUNITY" }), /already exists/);
  const minted = mintSealedNft(registry, { templateId: "limited", ownerId: "u1" });
  assert.throws(() => mintSealedNft(minted.state, { templateId: "limited", ownerId: "u2" }), /max supply/);
  assert.throws(() => createNftRegistry({ templates: [{ id: "bad", class: "ALIEN" }] }), /Unknown NFT class/);
});

test("a valid code unlocks a sealed NFT once and stores no plaintext code", async () => {
  const { registry, nft, locks } = setup();
  const issued = await issueCodeLock(locks, { nftId: nft.id, questId: "genesis", code: "GENESIS-SECRET-2026", now: 20 });
  assert.equal(JSON.stringify(issued.state).includes("GENESIS-SECRET-2026"), false);
  const result = await redeemCodeLock({ registry, codeLockState: issued.state, lockId: issued.lock.id, code: "GENESIS-SECRET-2026", actorId: "user-1", now: 30 });
  assert.equal(result.allowed, true);
  assert.equal(getNft(result.registry, nft.id).status, "ACTIVE");
  assert.equal(result.codeLockState.locks[issued.lock.id].status, "EXHAUSTED");
  const replay = await redeemCodeLock({ registry: result.registry, codeLockState: result.codeLockState, lockId: issued.lock.id, code: "GENESIS-SECRET-2026", actorId: "user-1", now: 31 });
  assert.equal(replay.allowed, false);
});

test("wrong code, wrong owner, assigned recipient and missing achievements are rejected", async () => {
  const { registry, nft, locks } = setup();
  const issued = await issueCodeLock(locks, { nftId: nft.id, questId: "secret", code: "SECRET-CODE-2026", issuedTo: "user-1", requiredAchievements: ["fragment-a"] });
  let result = await redeemCodeLock({ registry, codeLockState: issued.state, lockId: issued.lock.id, code: "wrong-code-2026", actorId: "user-1", completedAchievements: ["fragment-a"] });
  assert.equal(result.allowed, false);
  result = await redeemCodeLock({ registry, codeLockState: issued.state, lockId: issued.lock.id, code: "SECRET-CODE-2026", actorId: "other-user", completedAchievements: ["fragment-a"] });
  assert.match(result.reason, /assigned/);
  result = await redeemCodeLock({ registry, codeLockState: issued.state, lockId: issued.lock.id, code: "SECRET-CODE-2026", actorId: "user-1" });
  assert.match(result.reason, /Missing required/);
  result = await redeemCodeLock({ registry, codeLockState: issued.state, lockId: issued.lock.id, code: "SECRET-CODE-2026", actorId: "user-1", completedAchievements: ["fragment-a"] });
  assert.equal(result.allowed, true);
});

test("expired lock is marked expired and cannot unlock NFT", async () => {
  const { registry, nft, locks } = setup();
  const issued = await issueCodeLock(locks, { nftId: nft.id, questId: "timed", code: "TIMED-CODE-2026", expiresAt: 50, now: 10 });
  const result = await redeemCodeLock({ registry, codeLockState: issued.state, lockId: issued.lock.id, code: "TIMED-CODE-2026", actorId: "user-1", now: 50 });
  assert.equal(result.allowed, false);
  assert.equal(result.codeLockState.locks[issued.lock.id].status, "EXPIRED");
  assert.equal(getNft(result.registry, nft.id).status, "SEALED");
});

test("invalid code lengths and lock limits are rejected", async () => {
  const { nft, locks } = setup();
  await assert.rejects(() => issueCodeLock(locks, { nftId: nft.id, questId: "q", code: "short" }), /at least 8/);
  await assert.rejects(() => issueCodeLock(locks, { nftId: nft.id, questId: "q", code: "LONG-ENOUGH-CODE", maxRedemptions: 0 }), /positive integer/);
});
