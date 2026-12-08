import { ConstantProductAMM } from "./amm.js";
import { VirtualMempool } from "./mempool.js";
import { createBot, planBotAction, BOT_TYPES } from "../bots/strategies.js";

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

export function runSimulation({
  seed = 42, tokenCount = 5, botCount = 100, initialLiquidity = 1000,
  feeBps = 30, maxActionsPerBot = 1
} = {}) {
  if (!Number.isInteger(tokenCount) || tokenCount < 1 || tokenCount > 5) throw new RangeError("tokenCount must be 1..5");
  if (!Number.isInteger(botCount) || botCount < 1 || botCount > 10_000) throw new RangeError("botCount must be 1..10000");
  if (!(initialLiquidity > 0)) throw new RangeError("initialLiquidity must be positive");

  const random = seededRandom(seed);
  const markets = Array.from({ length: tokenCount }, (_, i) => ({
    tokenId: `TOKEN-${i + 1}`,
    amm: new ConstantProductAMM({ baseReserve: initialLiquidity * 1000, quoteReserve: initialLiquidity, feeBps })
  }));
  const mempool = new VirtualMempool();
  const bots = Array.from({ length: botCount }, (_, i) => createBot({
    id: `bot-${i + 1}`,
    type: BOT_TYPES[Math.floor(random() * BOT_TYPES.length)],
    budget: 1 + random() * 20,
    latencyMs: Math.floor(random() * 1200),
    priority: Math.floor(random() * 10)
  }));

  const events = [];
  for (const bot of bots) {
    const market = markets[Math.floor(random() * markets.length)];
    const context = { liquidityAdded: true, signal: random() > 0.55, volatility: random() * 0.2 };
    const action = planBotAction(bot, market.amm.snapshot(), context);
    if (!action) continue;
    mempool.submit({ ...action, tokenId: market.tokenId, walletId: bot.id, arrival: bot.latencyMs });
  }

  for (const tx of mempool.drain()) {
    const market = markets.find(m => m.tokenId === tx.tokenId);
    const result = market.amm.buyBase(tx.amount);
    const bot = bots.find(b => b.id === tx.botId);
    bot.spent += tx.amount;
    bot.purchases += 1;
    events.push({ walletId: tx.walletId, tokenId: tx.tokenId, delayMs: tx.arrival, amountIn: tx.amount, amountOut: result.amountOut, executionPrice: result.price });
  }

  const detection = events.length ? (awaitlessScore(events)) : { score: 0, signals: [] };
  return {
    seed, tokenCount, botCount, executed: events.length,
    markets: markets.map(m => ({ tokenId: m.tokenId, ...m.amm.snapshot() })),
    detection, events
  };
}

function awaitlessScore(events) {
  const total = events.length;
  const fast = events.filter(e => e.delayMs <= 250).length / total;
  const walletCounts = new Map();
  for (const e of events) walletCounts.set(e.walletId, (walletCounts.get(e.walletId) ?? 0) + 1);
  const repeated = [...walletCounts.values()].filter(n => n > 1).length / Math.max(1, walletCounts.size);
  const score = Math.round(Math.min(100, fast * 45 + repeated * 25));
  const signals = [];
  if (fast > 0.6) signals.push("high share of near-launch actions");
  if (repeated > 0.5) signals.push("many wallets submitted multiple actions");
  return { score, signals };
}
