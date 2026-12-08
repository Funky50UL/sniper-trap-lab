# NFT CODE LOCK — Architecture Blueprint

Status: architecture baseline (simulation-first)
Target project: SNIPER TRAP LAB
Future integration: EGGOSYSTEM / TON (separate adapter phase)

> This document specifies a deterministic sandbox architecture. It does not implement wallet connections, cryptographic signatures, TON contracts, NFT minting, or real asset transfers.

## 1. Product principles

1. Every NFT acquisition or unlock path is gated by a CODE LOCK.
2. Codes are issued by quest completions or explicitly authorized team campaigns.
3. The three NFT composition modes are supported:
   - `NESTED`: child NFT remains an independent asset owned by the parent container.
   - `ABSORBED`: source NFT is consumed; its approved attributes and provenance are transferred to the target.
   - `BOUND`: component becomes an irreversible part of the target recipe.
4. All composition and unlock operations are deterministic, validated, and audit logged.
5. Rarity is rule-based, never assigned by an unseeded random roll.
6. Team Vault assets are isolated from community assets and ordinary simulated wallets.
7. The simulator remains the source of truth until a separately approved on-chain integration exists.

## 2. Bounded contexts / engines

| Engine | Responsibility |
| --- | --- |
| Quest Engine | Quest definitions, completion proofs, reward grants |
| Code Lock Engine | Code issuance, secure code verification, expiry, redemption, replay prevention |
| NFT Registry | Canonical NFT records, ownership, status, collection and provenance |
| Passport Engine | Staker/community identity passport and derived attributes |
| Team Vault | Team-only NFT class, allowlist and restricted operations |
| Nested NFT Engine | Parent-child relations, nesting limits, extraction rules |
| Assembly Engine | Recipes, ingredient validation, atomic composition |
| Rarity Engine | Deterministic rarity scoring and tier assignment |
| Attribute Engine | Base, module-derived, inherited and dynamic attributes |
| Audit Engine | Append-only domain event history |
| Persistence Adapter | Snapshot/load interface for local simulation; future storage adapters |

Engines should be small ES modules under `src/engine/nft/`. UI code must call domain functions rather than mutate NFT state directly.

## 3. Core domain model

### NFT record

```js
{
  id: "nft_...",
  collectionId: "community_genesis",
  class: "PASSPORT | TEAM | COMMUNITY | MODULE | ARTIFACT",
  ownerId: "sim_wallet_...",
  status: "SEALED | ACTIVE | NESTED | CONSUMED | BOUND | REVOKED",
  rarity: "COMMON | UNCOMMON | RARE | EPIC | LEGENDARY | MYTHIC",
  baseAttributes: {},
  derivedAttributes: {},
  dynamicAttributes: {},
  parentNftId: null,
  childNftIds: [],
  provenance: [],
  createdAt: 0,
  updatedAt: 0,
  metadataVersion: 1
}
```

The registry owns canonical state. UI metadata is a projection and must not be trusted as authorization input.

### Code lock record

```js
{
  id: "lock_...",
  targetNftId: "nft_...",
  questId: "quest_...",
  codeDigest: "...",
  codeId: "code_...",
  issuedTo: null,             // null means bearer code
  maxRedemptions: 1,
  redemptionCount: 0,
  expiresAt: null,
  requiredNftIds: [],
  requiredAchievements: [],
  allowedClasses: ["COMMUNITY"],
  status: "ACTIVE | EXPIRED | EXHAUSTED | REVOKED",
  createdAt: 0
}
```

Never store plaintext unlock codes in persisted state or audit events. The sandbox should use a salted digest and constant-time comparison helper where practical. A real deployment must issue and verify codes server-side; client-side code checks are not secure.

### Module / recipe definition

```js
{
  id: "recipe_genesis_core",
  outputTemplateId: "genesis_core",
  ingredients: [
    { class: "MODULE", moduleType: "CORE", quantity: 1, mode: "NESTED" },
    { class: "MODULE", moduleType: "MEMORY", quantity: 1, mode: "ABSORBED" },
    { class: "MODULE", moduleType: "KEY", quantity: 1, mode: "BOUND" }
  ],
  requiredQuestIds: [],
  requiredRarity: null,
  maxNestingDepth: 4,
  outputAttributeRules: {},
  rarityRuleId: "rarity_genesis"
}
```

Recipes are immutable/versioned once used. New rules create a new recipe version; historical assembly records retain the exact version used.

## 4. CODE LOCK lifecycle

1. Quest Engine records a successful quest completion.
2. Reward policy issues a code lock entitlement for a specific NFT or reward template.
3. Code Lock Engine validates the submitted code digest, recipient binding, expiry, lock status and prerequisite achievements/NFTs.
4. A single atomic domain operation marks the code redeemed and changes the target NFT from SEALED to ACTIVE.
5. NFT Registry records ownership and provenance.
6. Audit Engine records success or rejection reason without plaintext code.
7. Duplicate/replayed redemption is rejected.

A lock can require multiple prerequisites. All requirements must pass before redemption. Failed attempts do not consume a valid code unless a separate rate-limit policy explicitly says otherwise.

## 5. Hybrid assembly semantics

### NESTED
- Parent receives a child reference; child keeps its NFT identity and provenance.
- Child status becomes NESTED and it cannot be independently transferred while nested.
- Extraction is permitted only when the recipe's extraction policy allows it.
- Parent attributes may derive from the child's current eligible attributes.

### ABSORBED
- Source NFT status becomes CONSUMED and it cannot be reused.
- A provenance snapshot is copied into the target assembly record.
- Only explicitly whitelisted attributes are transferred; identity, ownership and historical events are not rewritten.
- The target records the consumed source IDs permanently.

### BOUND
- Source component status becomes BOUND and a permanent parent-child relation is recorded.
- Ordinary extraction is prohibited.
- A future migration or recovery mechanism, if ever introduced, must be a separate privileged and audited operation.

### Atomicity and invariants
- Validate all ingredients before changing any NFT.
- Apply all ingredient state transitions and create the output in one transaction-like state update.
- If any step fails, leave all inputs unchanged.
- An NFT can be consumed, nested or bound only once at a time.
- Reject self-parenting, cycles and nesting beyond the configured maximum depth.
- Reject duplicate ingredient use and duplicate output creation for the same assembly request.
- Ownership must be compatible across all ingredients unless a recipe explicitly supports a team-authorized escrow flow.

## 6. Attributes and rarity

Attributes are separated into four layers:
- Base: immutable template attributes.
- Module-derived: calculated from nested, absorbed or bound modules.
- Dynamic: derived from current state, e.g. active staking tier or achievement count.
- Historical: immutable milestones and provenance facts.

The displayed attribute view is calculated from these layers. It must not overwrite the underlying provenance.

Rarity is calculated from a versioned deterministic rule using explicit inputs such as quest difficulty, recipe uniqueness, number and tier of valid modules, and verified achievements. Do not use wallet balance or payment amount as a rarity shortcut. Store both the score inputs and the rule version so rarity can be reproduced.

Suggested tiers: COMMON, UNCOMMON, RARE, EPIC, LEGENDARY, MYTHIC. Thresholds are configuration, not hard-coded assumptions.

Dynamic attributes may change; rarity should normally be minted/finalized at creation and remain historically stable. If an evolving rarity system is later desired, expose it as a separate current-rank field while retaining original minted rarity.

## 7. NFT classes and access boundaries

### PASSPORT
- One simulated passport per participant identity by default.
- Reads staking history and achievements through explicit adapters.
- VIP status is derived from active staking positions; it is not itself proof of wallet ownership.
- Passport may be non-transferable in the initial model.

### TEAM
- Owned only by IDs in the Team Allowlist.
- Separate Team Vault collection namespace.
- No public claim, trade, transfer or assembly path.
- May grant a simulated capability such as managing a designated liquidity pool.
- A Team NFT does not itself move liquidity or authorize real on-chain transactions.

### COMMUNITY
- Open to eligible participants, but every claim is unlocked through a valid code.
- Quest conditions and code locks are independently validated.
- Public trading/transfer rules are configurable per collection, not assumed.

### MODULE / ARTIFACT
- Modules are also NFT records and must be unlocked by a code lock.
- Their type and allowed assembly modes are defined by immutable templates.
- Some modules may be quest-bound, team-only, single-use or non-extractable.

Access checks must be capability-based and class-aware. Do not use a single global "NFT owner" check for all operations.

## 8. Passport integration with staking

Passport Engine consumes a read-only staking projection:
- active tier / VIP level;
- total active principal by simulated token;
- completed staking duration;
- lifetime reward claims;
- early-exit history and penalties;
- achievements.

The passport must not modify staking balances, reward reserves or treasury buckets. Staking remains the source of truth for staking facts.

## 9. Audit event vocabulary

Suggested events:
- `quest.completed`
- `lock.issued`
- `lock.redeemed`
- `lock.rejected`
- `nft.created`
- `nft.transferred`
- `nft.nested`
- `nft.extracted`
- `nft.absorbed`
- `nft.bound`
- `nft.assembled`
- `nft.rarity.calculated`
- `team.access.granted`
- `team.access.denied`

Events include actor ID, entity IDs, timestamp, rule/recipe version and a concise reason. Never include plaintext codes or secrets.

## 10. Proposed module layout

```text
src/engine/nft/
  constants.js
  registry.js
  code-lock.js
  quests.js
  passports.js
  team-vault.js
  nested.js
  assembly.js
  rarity.js
  attributes.js
  audit.js
  index.js

tests/nft/
  registry.test.js
  code-lock.test.js
  quests.test.js
  passports.test.js
  team-vault.test.js
  nested.test.js
  assembly.test.js
  rarity.test.js
  attributes.test.js
```

The first implementation milestone should be the domain core and unit tests, without UI changes:
1. NFT registry and immutable templates.
2. Code issuance/redemption and replay protection.
3. Team/community class boundaries.
4. Hybrid assembly with NESTED, ABSORBED and BOUND.
5. Cycle/depth/duplicate-consumption safeguards.
6. Deterministic attributes and rarity.
7. Passport read-only staking projection.
8. UI only after the domain invariants pass.

## 11. Security and future TON boundary

- No private keys, seed phrases, wallet signing or RPC calls in this simulator.
- Never trust client-side code validation for production.
- Future TON integration requires a separate threat model and contract design for code redemption, ownership, nested asset representation, royalties/transferability and metadata updates.
- A TON NFT cannot be assumed to support arbitrary nested NFTs natively; the future adapter may need registry contracts and off-chain metadata/indexing.
- Team isolation must be enforced by contracts and/or trusted backend policy in production, not by hidden UI controls.
- Quest codes must be high entropy, scoped, rate-limited, revocable and protected against replay in production.

## 12. Acceptance criteria for the first implementation

- A valid code unlocks exactly one eligible sealed NFT.
- Expired, revoked, wrong-recipient and already-redeemed codes fail.
- Plaintext codes never appear in stored state or audit output.
- Community users cannot claim Team Vault NFTs.
- NESTED preserves child identity and obeys extraction policy.
- ABSORBED consumes the source exactly once and preserves provenance.
- BOUND cannot be extracted by ordinary operations.
- Failed assembly leaves all inputs unchanged.
- Cycles, over-depth nesting, duplicate ingredients and cross-owner assembly are rejected.
- Rarity results are deterministic and reproducible from stored rule version and inputs.
- Passport projections cannot mutate staking state.
