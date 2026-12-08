# SNIPER TRAP LAB

A deterministic, offline laboratory for studying automated trading behavior against a simulated constant-product AMM.

> Simulation only. No wallet connection, RPC calls, signing, or live transactions.

## Features
- Constant-product AMM with configurable fee and price impact.
- Virtual mempool with deterministic priority ordering.
- Five virtual sniper strategies with distinct exit behavior.
- Per-bot virtual cash, token holdings, fees, equity and PnL.
- Aggregate buy/sell volume, profitable/losing bot counts and detection signals.
- Reproducible experiments using a seeded random generator.
- Configurable 1–5 token markets and up to 10,000 virtual agents.

## Quick start
```bash
npm install
npm run dev
```

Run tests:
```bash
npm test
npm run build
```

## Model notes
The AMM uses `x * y = k` with fees deducted from trade input before reserve pricing. Each bot begins with a virtual quote-currency budget. Buys acquire base tokens; strategy-specific partial exits sell a fraction of those holdings. Final equity is cash plus remaining holdings marked at each market's final spot price. PnL is final equity minus starting cash.

The mempool sorts by simulated priority, then arrival time, then stable sequence ID. The simulator uses a seeded PRNG so a run can be repeated exactly.

Detection scores are heuristic indicators based on simulated launch timing and wallet activity. They are not proof of malicious intent and are not a real-world accuracy metric. PnL is a sandbox model result, not a prediction of live market performance.
