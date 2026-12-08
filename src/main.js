import { runSimulation } from "./engine/simulator.js";
import "./style.css";

const app = document.querySelector("#app");
app.innerHTML = `
  <header><div class="eyebrow">OFFLINE MARKET LAB</div><h1>SNIPER <span>TRAP</span> LAB</h1><p>Deterministic sandbox for virtual launch-market experiments.</p></header>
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
      <div class="section-head"><h2>Live experiment results</h2><span class="pill">SIMULATED</span></div>
      <div class="metrics">
        <div><small>Executed buys</small><strong id="executed">—</strong></div>
        <div><small>Detection score</small><strong id="score">—</strong></div>
        <div><small>Markets</small><strong id="marketCount">—</strong></div>
      </div>
      <h3>Market states</h3><div id="markets" class="market-list"></div>
      <h3>Detection signals</h3><ul id="signals"><li>Run an experiment to begin.</li></ul>
      <h3>Recent virtual executions</h3><div class="table-wrap"><table><thead><tr><th>Wallet</th><th>Token</th><th>Delay</th><th>Quote in</th><th>Base out</th></tr></thead><tbody id="events"></tbody></table></div>
    </section>
  </main>
  <footer>All balances and transactions are fictional. No network or wallet access.</footer>
`;

const $ = (id) => document.getElementById(id);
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
    $("score").textContent = result.detection.score + "/100";
    $("marketCount").textContent = result.markets.length;
    $("markets").innerHTML = result.markets.map(m => `<div class="market"><b>${m.tokenId}</b><span>Price: ${m.spotPrice.toFixed(6)}</span><span>Quote reserve: ${m.quoteReserve.toFixed(2)}</span></div>`).join("");
    $("signals").innerHTML = result.detection.signals.length ? result.detection.signals.map(s => `<li>${s}</li>`).join("") : "<li>No high-intensity signals detected.</li>";
    $("events").innerHTML = result.events.slice(0, 25).map(e => `<tr><td>${e.walletId}</td><td>${e.tokenId}</td><td>${e.delayMs} ms</td><td>${e.amountIn.toFixed(4)}</td><td>${e.amountOut.toFixed(4)}</td></tr>`).join("");
  } catch (error) {
    alert(error.message);
  }
});
$("run").click();
