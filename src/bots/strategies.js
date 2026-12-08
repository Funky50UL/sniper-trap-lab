export const BOT_TYPES = ["instant", "liquidity-watcher", "copy-trader", "multi-wallet", "adaptive"];

export function createBot({ id, type = "instant", budget = 10, latencyMs = 100, priority = 0 }) {
  if (!BOT_TYPES.includes(type)) throw new RangeError(`Unknown bot type: ${type}`);
  if (!(budget > 0) || !Number.isFinite(budget)) throw new RangeError("budget must be positive");
  return { id, type, budget, latencyMs, priority, spent: 0, purchases: 0, lastObservedPrice: null };
}

export function planBotAction(bot, market, context = {}) {
  const available = Math.max(0, bot.budget - bot.spent);
  if (!available) return null;
  const fraction = bot.type === "adaptive" ? (context.volatility > 0.1 ? 0.08 : 0.2) : 0.15;
  const amount = Math.min(available, bot.budget * fraction);
  if (bot.type === "liquidity-watcher" && !context.liquidityAdded) return null;
  if (bot.type === "copy-trader" && !context.signal) return null;
  return { botId: bot.id, side: "buy", amount, priority: bot.priority, arrival: bot.latencyMs };
}
