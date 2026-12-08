import { runSimulation } from "./engine/simulator.js";
import "./style.css";

const app = document.querySelector("#app");
app.innerHTML = `
  <header><div class="eyebrow">OFFLINE MARKET LAB · V0.2.0</div><h1>SNIPER <span>TRAP</span> LAB</h1><p>Virtual launch-market competition, portfolio accounting and PnL analysis.</p></header>
  <main>
    <section class="panel controls">
      <h2>Experiment setup</h2>
      <label>Virtual tokens <output id="tokenOut">5</output><input id="tokens" type="range" min="1" max="5" value="5"></label>
      <label>Virtual bots <output id="botOut">500</output><input id="bots" type="range" min="10" max="5000" step="10" value="500"></label>
      <label>Initial quote liquidity<input id="liquidity" type="number" min="10" max="100000" value="1000"></label>
      <label>AMM fee (basis points)<input id="fee" type="number" min="0" max="999" value="30"></label>
      <label>Random seed<input id="seed" type="number" value="42"></label>
      <button id="run">Run simulation</button>
    </section>
    <section class="panel results">
      <div class="section-head"><h2>Experiment results</h2><span class="pill">SIMULATED</span></div>
      <div class="metrics">
        <div><small>Executed trades</small><strong id="executed">—</strong></div>
        <div><small>Net PnL</small><strong id="pnl">—</strong></div>
        <div><small>Profitable bots</small><strong id="winners">—</strong></div>
        <div><small>Detection score</small><strong id="score">—</strong></div>
      </div>
      <div class="submetrics"><span>Buy trades: <b id="buys">—</b></span><span>Sell trades: <b id="sells">—</b></span><span>Fees (quote eq.): <b id="fees">—</b></span></div>
      <h3>Market states</h3><div id="markets" class="market-list"></div>
      <h3>Detection signals</h3><ul id="signals"><li>Run an experiment to begin.</li></ul>
      <h3>Top and bottom bot PnL</h3><div class="table-wrap"><table><thead><tr><th>Bot</th><th>Strategy</th><th>Equity</th><th>PnL</th><th>PnL %</th></tr></thead><tbody id="portfolios"></tbody></table></div>
      <h3>Recent virtual executions</h3><div class="table-wrap"><table><thead><tr><th>Side</th><th>Wallet</th><th>Token</th><th>Delay</th><th>Input</th><th>Output</th></tr></thead><tbody id="events"></tbody></table></div>
    </section>
  </main>
  <footer>All accounts, balances and transactions are fictional. No wallet or network access.</footer>
`;

const $ = id => document.getElementById(id);
const fmt = value => Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
$("tokens").addEventListener("input", () => $("tokenOut").textContent = $("tokens").value);
$("bots").addEventListener("input", () => $("botOut").textContent = $("bots").value);

$("run").addEventListener("click", () => {
  try {
    const result = runSimulation({
      tokenCount: Number($("tokens").value),
      botCount: Number($("bots").value),
      initialLiquidity: Number($("liquidity").value),
      feeBps: Number($("fee").value),
      seed: Number($("seed").value)
    });
    $("executed").textContent = result.executed.toLocaleString();
    $("pnl").textContent = fmt(result.summary.totalPnl);
    $("winners").textContent = `${result.summary.profitableBots} / ${result.botCount}`;
    $("score").textContent = result.detection.score + "/100";
    $("buys").textContent = result.summary.buyCount;
    $("sells").textContent = result.summary.sellCount;
    $("fees").textContent = fmt(result.summary.feesQuoteEquivalent);
    $("markets").innerHTML = result.markets.map(m => `<div class="market"><b>${m.tokenId}</b><span>Start: ${m.initialPrice.toFixed(6)}</span><span>Final: ${m.spotPrice.toFixed(6)}</span><span>Quote reserve: ${fmt(m.quoteReserve)}</span></div>`).join("");
    $("signals").innerHTML = result.detection.signals.length ? result.detection.signals.map(s => `<li>${s}</li>`).join("") : "<li>No high-intensity signals detected.</li>";
    const ranked = [...result.bots].sort((a,b) => b.pnl - a.pnl);
    const selected = [...ranked.slice(0, 8), ...ranked.slice(-5).reverse()];
    $("portfolios").innerHTML = selected.map(b => `<tr><td>${b.id}</td><td>${b.type}</td><td>${fmt(b.equity)}</td><td class="${b.pnl >= 0 ? "positive" : "negative"}">${fmt(b.pnl)}</td><td>${b.pnlPct.toFixed(2)}%</td></tr>`).join("");
    $("events").innerHTML = result.events.slice(-30).reverse().map(e => `<tr><td>${e.side.toUpperCase()}</td><td>${e.walletId}</td><td>${e.tokenId}</td><td>${e.delayMs} ms</td><td>${fmt(e.amountIn)}</td><td>${fmt(e.amountOut)}</td></tr>`).join("");
  } catch (error) {
    alert(error.message);
  }
});
$("run").click();
