# SNIPER TRAP LAB

A deterministic, offline laboratory for studying automated trading behavior and testing defensive launch policies against synthetic sniper-bot scenarios.

> Simulation only. No wallet connection, RPC calls, signing, or live transactions.

## Features
- Constant-product AMM with configurable visible AMM fees, separate hidden output deductions and price impact.
- Separate fee accounting: visible fee, hidden fee, quote-equivalent total and per-trade breakdown.
- Virtual project treasury with cumulative visible/hidden fee income and a transaction-level collection ledger.
- Configurable 100% treasury split across liquidity, developer fund, burn and reserve, with per-bucket balances.
- Manual virtual transfers between treasury buckets, with overdraft protection, total-balance conservation and an operation ledger.
- Dedicated staking rewards treasury bucket, funded only from the reserve bucket through the selected governance quorum and timelock; claims debit both token-specific reserves and the treasury pool.
- Selectable treasury governance modes: disabled, 2-of-3, 3-of-5 or 4-of-5 guardians.
- Optional team-only liquidity access: an editable wallet allowlist restricts pool creation and liquidity additions while keeping buys and sells open to everyone.
- Liquidity access checks record allowed and blocked attempts in a separate audit ledger.
- Staking access policy with team-controlled open/close periods; all simulated users may deposit while open, and existing stakes remain withdrawable after closure.
- Four selectable staking tiers (Flex, Silver, Gold, Diamond) with tier-specific APR, lock period and early-exit penalty.
- VIP status based on the highest active staking tier, with audit-tracked early exits, withheld penalties and net principal returned.
- Independent token burn access policy: burning can be disabled or restricted to the shared team allowlist; accepted burns reduce simulated wallet balances and tracked supply, with cumulative burn totals and an audit ledger.
- Configurable large-transfer threshold and timelock delay; small transfers execute immediately, while large transfers in enabled modes require the selected independent approval quorum.
- Pending proposals reserve source funds, can be cancelled by an authorized guardian, and are recorded in an append-only audit log.
- Virtual mempool with deterministic priority ordering.
- Five virtual bot strategies with separate budgets, holdings, exits and PnL.
- Four defensive policy tournament scenarios: launch rush, staggered arrivals, multi-wallet cluster and adaptive timing.
- Configurable launch guard, per-owner action cap, cooldown and maximum buy size.
- Detection and policy metrics, including sniper block rate and organic-user false-positive rate.
- Reproducible seeded experiments, 1–5 token markets and up to 10,000 virtual agents.

- NFT Registry with sealed NFT issuance, template supply limits and Team Vault allowlist checks.
- CODE LOCK issuance and redemption using salted SHA-256 digests, recipient binding, expiry, achievement prerequisites and replay protection.
- NFT unlocks are audited without storing plaintext quest codes. NFT CODE LOCK v1.4.0 is simulation-only; no NFT is minted on TON.

## Quick start
```bash
npm install
npm run dev
```

Run tests and production build:
```bash
npm test
npm run build
```

## Defensive policy model
The tournament creates synthetic wallet events and evaluates them in arrival order. A policy can reject an event because it arrived inside the launch guard, exceeded the maximum buy size, exceeded the per-owner action cap, or violated the cooldown. The multi-wallet scenario intentionally groups several wallet IDs under a shared simulated owner so owner-level limits can be compared with wallet-only controls.

The tournament reports blocked attempts and the percentage of sniper-like versus organic-like synthetic actions blocked. These are controlled simulation metrics, not real-world accuracy estimates. Tight policies may block legitimate activity; inspect the organic false-positive rate alongside the block rate.

## Liquidity access policy
The optional liquidity access policy has two modes: unrestricted (`off`) and team-only (`team-only`). In team-only mode, only exact wallet addresses in the configured project-team allowlist may create a pool or add liquidity. Other wallets may still buy and sell. Both successful and rejected checks are recorded in the local audit log. The allowlist and policy are simulation settings only; no wallet is connected and no on-chain permission is enforced.

## Token burn access policy
Token burning has two independent modes: disabled (`off`) and team-only (`team-only`). In team-only mode, only exact wallet IDs/addresses in the shared project-team allowlist may burn. A successful simulated burn deducts from that wallet's tracked token balance, reduces tracked supply and increments the cumulative burned amount. Rejected attempts are also audited. The supply metric is deliberately limited to virtual bot holdings represented in the current simulation; it is not a complete on-chain token supply calculation. This is a local simulation only and does not send a burn transaction.

## Market model
The AMM uses `x * y = k` with the visible AMM fee deducted from trade input before reserve pricing. The optional hidden fee is modeled separately as an additional deduction from the trader's output (base tokens on buys, quote currency on sells); it is reported independently and included in total quote-equivalent costs. The hidden fee is a simulation parameter, not an endorsement of undisclosed charges. Every collected fee is credited to an isolated virtual project treasury; its balance, visible/hidden income split and cumulative transaction ledger are included in simulation results. Treasury allocation percentages must sum to exactly 100%; the default split is 40% liquidity, 20% developers, 20% burn and 20% reserve. Each ledger row records its four-way allocation. These buckets are accounting simulations only: no liquidity is actually added and tokens are not actually burned. Manual treasury-manager transfers only reclassify virtual balances between buckets; no funds leave the simulation. Each virtual bot starts with a quote-currency budget, acquires base tokens, then makes a strategy-specific partial exit. Final equity is cash plus remaining holdings marked at final spot price.

All agents, balances, trades and policy outcomes are fictional. Detection scores and PnL are sandbox metrics, not proof of malicious intent or predictions of live market performance.

## Staking access policy
Staking access has two modes: disabled (`off`) and team-controlled periods (`team-only`). In team-only mode, only exact wallet IDs/addresses in the shared team allowlist may open or close a staking period. While the period is open, every wallet with a sufficient simulated token balance may deposit; participants do not need to be on the team allowlist. Closing the period blocks new deposits. Previously deposited balances remain tracked and may be withdrawn even while the period is closed or staking access is switched off. Rewards use a configurable simple APR, a fixed per-token reward reserve, and a configurable lock period. Claims are capped by the remaining reserve and cannot be replayed for the same accrued amount. Principal withdrawals are blocked until the lock matures; closing the deposit period does not erase existing positions. No real token transfers occur. Balances are limited to the virtual bot holdings created by the current simulation.

## Staking rewards
The sandbox staking engine supports four staking tiers with position-specific APR, lock period, and early-exit penalty, plus a fixed reward reserve per simulated token. Rewards accrue using simple interest: principal × that position's APR × elapsed time / 365-day year. Claims are credited in the same simulated token and reduce the finite reward reserve; if the reserve cannot cover the full claim, the claim is rejected rather than partially paid. Each position tracks its own claimed amount to prevent claiming the same accrual twice. Principal withdrawals are allowed without penalty after the position's lock period matures. Before maturity, a participant may use early exit; the tier penalty is withheld from returned principal and tracked in the local staking audit. Closing staking periods blocks new deposits but does not erase existing positions. Reward reserves start at zero and must be funded from the project Treasury Reserve bucket into the dedicated Staking Rewards bucket. Funding uses the same transfer threshold, guardian quorum and timelock rules as other treasury transfers. Each funding action is assigned to one selected token; a successful claim reduces both that token’s reserve and the aggregate Staking Rewards treasury bucket. The reward bucket cannot be manually drained or funded from another treasury bucket. VIP status is derived from the highest active tier held by a wallet and is not a transferable membership credential. This is not a yield promise or a live staking contract; no rewards are generated on-chain and no real assets move.

## NFT CODE LOCK v1.4.0

The first NFT CODE LOCK milestone adds a simulation-only NFT registry and code-gated unlock flow. NFT templates define a class, attributes, transferability and optional max supply. Minted NFTs begin in `SEALED` state. Team Vault templates can only be issued to IDs present in the registry's Team Wallet Allowlist.

Code locks store a salted SHA-256 digest rather than the plaintext code. Redemption checks lock status, expiry, recipient binding, NFT ownership, required quest achievements and replay limits before activating the sealed NFT. Successful and rejected attempts are recorded in the local audit log without recording the submitted code. A code lock is single-use and unlocks one target NFT.

This is a local deterministic sandbox, not a production authentication boundary. Production quest codes must be issued and verified by a trusted backend with rate limits and appropriate abuse controls. No wallet connection, TON RPC, signature, NFT mint or real asset transfer is performed.

Architecture blueprint: [docs/NFT-CODE-LOCK-ARCHITECTURE.md](docs/NFT-CODE-LOCK-ARCHITECTURE.md).
