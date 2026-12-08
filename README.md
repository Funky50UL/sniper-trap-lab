# SNIPER TRAP LAB

A deterministic, offline laboratory for studying automated trading behavior and testing defensive launch policies against synthetic sniper-bot scenarios.

> Simulation only. No wallet connection, RPC calls, signing, or live transactions.

## Features
- Constant-product AMM with configurable fees and price impact.
- Virtual mempool with deterministic priority ordering.
- Five virtual bot strategies with separate budgets, holdings, exits and PnL.
- Four defensive policy tournament scenarios: launch rush, staggered arrivals, multi-wallet cluster and adaptive timing.
- Configurable launch guard, per-owner action cap, cooldown and maximum buy size.
- Detection and policy metrics, including sniper block rate and organic-user false-positive rate.
- Reproducible seeded experiments, 1–5 token markets and up to 10,000 virtual agents.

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

## Market model
The AMM uses `x * y = k` with fees deducted from trade input before reserve pricing. Each virtual bot starts with a quote-currency budget, acquires base tokens, then makes a strategy-specific partial exit. Final equity is cash plus remaining holdings marked at final spot price.

All agents, balances, trades and policy outcomes are fictional. Detection scores and PnL are sandbox metrics, not proof of malicious intent or predictions of live market performance.
