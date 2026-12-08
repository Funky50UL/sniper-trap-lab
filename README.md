# SNIPER TRAP LAB

A deterministic, offline laboratory for studying automated trading behavior against a simulated constant-product AMM.

> Simulation only. No wallet connection, RPC calls, signing, or live transactions.

## Features
- Constant-product AMM with configurable fee and slippage.
- Virtual mempool with deterministic priority ordering.
- Virtual sniper strategies: instant, liquidity watcher, copy-trader, multi-wallet cohort, adaptive.
- Detection scoring based on observable simulated behavior.
- Reproducible experiments using a seeded random generator.
- Configurable 1–5 token markets and up to thousands of virtual agents.

## Quick start
```bash
npm install
npm run dev
```

Run tests:
```bash
npm test
```

## Model notes
The AMM uses `x * y = k` with a fee deducted from input before reserve pricing. The mempool sorts by simulated priority, then arrival time, then stable sequence ID. The simulator uses virtual accounts and a seeded PRNG so runs can be repeated.

Detection scores are heuristic indicators, not proof of malicious intent and not a real-world accuracy metric.
