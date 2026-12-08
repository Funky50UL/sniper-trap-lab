import { ConstantProductAMM } from "./amm.js";
import { VirtualMempool } from "./mempool.js";
import { createBot, planBotAction, BOT_TYPES } from "../bots/strategies.js";
import { scoreBehavior } from "../traps/detector.js";
import { createTreasury, DEFAULT_TREASURY_ALLOCATION, validateTreasuryAllocation } from "./treasury.js";

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function validateOptions({ seed, tokenCount, botCount, initialLiquidity, feeBps, hiddenFeeBps }) {
  if (!Number.isInteger(seed)) throw new RangeError("seed must be an integer");
  if (!Number.isInteger(tokenCount) || tokenCount < 1 || tokenCount > 5) throw new RangeError("tokenCount must be 1..5");
  if (!Number.isInteger(botCount) || botCount < 1 || botCount > 10_000) throw new RangeError("botCount must be 1..10000");
  if (!(initialLiquidity > 0) || !Number.isFinite(initialLiquidity)) throw new RangeError("initialLiquidity must be positive and finite");
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps >= 10_000) throw new RangeError("feeBps must be 0..9999");
  if (!Number.isInteger(hiddenFeeBps) || hiddenFeeBps < 0 || hiddenFeeBps >= 10_000) throw new RangeError("hiddenFeeBps must be 0..9999");
}

export function runSimulation({
  seed = 42, tokenCount = 5, botCount = 100, initialLiquidity = 1000,
  feeBps = 30, hiddenFeeBps = 0, treasuryAllocation = DEFAULT_TREASURY_ALLOCATION
} = {}) {
  validateOptions({ seed, tokenCount, botCount, initialLiquidity, feeBps, hiddenFeeBps });
  validateTreasuryAllocation(treasuryAllocation);
  const random = seededRandom(seed);
  const markets = Array.from({ length: tokenCount }, (_, i) => ({
    tokenId: `TOKEN-${i + 1}`,
    initialPrice: 1 / 1000,
    amm: new ConstantProductAMM({ baseReserve: initialLiquidity * 1000, quoteReserve: initialLiquidity, feeBps, hiddenFeeBps })
  }));
  const bots = Array.from({ length: botCount }, (_, i) => {
    const bot = createBot({
      id: `bot-${i + 1}`,
      type: BOT_TYPES[Math.floor(random() * BOT_TYPES.length)],
      budget: 1 + random() * 20,
      latencyMs: Math.floor(random() * 1200),
      priority: Math.floor(random() * 10)
    });
    return { ...bot, initialCash: bot.budget, cash: bot.budget, holdings: new Map(), buyCount: 0, sellCount: 0, realizedFees: 0, visibleFees: 0, hiddenFeesQuote: 0 };
  });

  const buyPool = new VirtualMempool();
  const buyEvents = [];
  for (const bot of bots) {
    const market = markets[Math.floor(random() * markets.length)];
    const context = { liquidityAdded: true, signal: random() > 0.55, volatility: random() * 0.2 };
    const action = planBotAction(bot, market.amm.snapshot(), context);
    if (!action) continue;
    const amount = Math.min(bot.cash, action.amount);
    if (amount <= 0) continue;
    buyPool.submit({ botId: bot.id, walletId: bot.id, tokenId: market.tokenId, side: "buy", amount, priority: bot.priority, arrival: bot.latencyMs });
  }

  for (const tx of buyPool.drain()) {
    const market = markets.find(m => m.tokenId === tx.tokenId);
    const bot = bots.find(b => b.id === tx.botId);
    const trade = market.amm.buyBase(tx.amount);
    bot.cash -= tx.amount;
    bot.holdings.set(tx.tokenId, (bot.holdings.get(tx.tokenId) ?? 0) + trade.amountOut);
    bot.buyCount += 1;
    bot.realizedFees += trade.fee;
    bot.visibleFees += trade.fee;
    bot.hiddenFeesQuote += trade.hiddenFee * trade.price;
    bot.realizedFees += trade.hiddenFee * trade.price;
    buyEvents.push({
      walletId: tx.walletId, tokenId: tx.tokenId, side: "buy",
      delayMs: tx.arrival, amountIn: tx.amount, amountOut: trade.amountOut,
      executionPrice: trade.price, fee: trade.fee, visibleFeeQuoteEquivalent: trade.fee, hiddenFee: trade.hiddenFee, hiddenFeeQuoteEquivalent: trade.hiddenFee * trade.price
    });
  }

  const sellPool = new VirtualMempool();
  for (const bot of bots) {
    const tokenId = [...bot.holdings.keys()][0];
    if (!tokenId) continue;
    const held = bot.holdings.get(tokenId);
    const sellFractions = {
      instant: 0.85, "liquidity-watcher": 0.55, "copy-trader": 0.35,
      "multi-wallet": 0.65, adaptive: random() < 0.5 ? 0.25 : 0.75
    };
    const fraction = sellFractions[bot.type];
    const delay = bot.latencyMs + 500 + Math.floor(random() * 2500);
    sellPool.submit({
      botId: bot.id, walletId: bot.id, tokenId, side: "sell",
      amount: held * fraction, priority: bot.priority, arrival: delay
    });
  }

  const sellEvents = [];
  for (const tx of sellPool.drain()) {
    const market = markets.find(m => m.tokenId === tx.tokenId);
    const bot = bots.find(b => b.id === tx.botId);
    const trade = market.amm.sellBase(tx.amount);
    bot.cash += trade.amountOut;
    bot.holdings.set(tx.tokenId, Math.max(0, (bot.holdings.get(tx.tokenId) ?? 0) - tx.amount));
    bot.sellCount += 1;
    bot.realizedFees += trade.fee * market.amm.spotPrice;
    bot.visibleFees += trade.fee * market.amm.spotPrice;
    bot.hiddenFeesQuote += trade.hiddenFee;
    bot.realizedFees += trade.hiddenFee;
    sellEvents.push({
      walletId: tx.walletId, tokenId: tx.tokenId, side: "sell",
      delayMs: tx.arrival, amountIn: tx.amount, amountOut: trade.amountOut,
      executionPrice: trade.price, fee: trade.fee, visibleFeeQuoteEquivalent: trade.fee * market.amm.spotPrice, hiddenFee: trade.hiddenFee, hiddenFeeQuoteEquivalent: trade.hiddenFee
    });
  }

  const marketResults = markets.map(m => ({
    tokenId: m.tokenId, initialPrice: m.initialPrice, ...m.amm.snapshot()
  }));
  const finalPrices = new Map(marketResults.map(m => [m.tokenId, m.spotPrice]));
  const botResults = bots.map(bot => {
    let markedHoldings = 0;
    for (const [tokenId, amount] of bot.holdings) markedHoldings += amount * finalPrices.get(tokenId);
    const equity = bot.cash + markedHoldings;
    const pnl = equity - bot.initialCash;
    return {
      id: bot.id, type: bot.type, initialCash: bot.initialCash, holdings: Object.fromEntries(bot.holdings),
      cash: bot.cash, markedHoldings, equity, pnl,
      pnlPct: bot.initialCash ? pnl / bot.initialCash * 100 : 0,
      buys: bot.buyCount, sells: bot.sellCount, feesPaid: bot.realizedFees, visibleFeesPaid: bot.visibleFees, hiddenFeesPaidQuote: bot.hiddenFeesQuote
    };
  });

  const totalInitial = botResults.reduce((sum, b) => sum + b.initialCash, 0);
  const totalEquity = botResults.reduce((sum, b) => sum + b.equity, 0);
  const totalPnl = totalEquity - totalInitial;
  const events = [...buyEvents, ...sellEvents];
  const buyDetection = scoreBehavior(buyEvents);
  const visibleFeesQuoteEquivalent = botResults.reduce((sum, b) => sum + b.visibleFeesPaid, 0);
  const hiddenFeesQuoteEquivalent = botResults.reduce((sum, b) => sum + b.hiddenFeesPaidQuote, 0);
  const feeLedger = events.map((event, index) => ({
    id: index + 1, walletId: event.walletId, tokenId: event.tokenId, side: event.side,
    visibleFee: event.visibleFeeQuoteEquivalent,
    hiddenFee: event.hiddenFeeQuoteEquivalent
  }));
  const treasury = createTreasury({
    visibleFees: visibleFeesQuoteEquivalent,
    hiddenFees: hiddenFeesQuoteEquivalent,
    ledger: feeLedger,
    allocation: treasuryAllocation
  });
  const summary = {
    totalInitial, totalEquity, totalPnl,
    pnlPct: totalInitial ? totalPnl / totalInitial * 100 : 0,
    profitableBots: botResults.filter(b => b.pnl > 1e-9).length,
    losingBots: botResults.filter(b => b.pnl < -1e-9).length,
    flatBots: botResults.filter(b => Math.abs(b.pnl) <= 1e-9).length,
    buyCount: buyEvents.length, sellCount: sellEvents.length,
    totalVolume: [...buyEvents, ...sellEvents].reduce((sum, e) => sum + (e.side === "buy" ? e.amountIn : e.amountOut), 0),
    feesQuoteEquivalent: treasury.balance, visibleFeesQuoteEquivalent, hiddenFeesQuoteEquivalent
  };

  return {
    seed, tokenCount, botCount, executed: events.length,
    markets: marketResults, bots: botResults, summary, treasury,
    detection: buyDetection, events
  };
}
