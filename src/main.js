import { runSimulation } from "./engine/simulator.js";
import { createTreasuryGovernance, submitGovernedTransfer, approveTreasuryПредложение, executeTreasuryПредложение, cancelTreasuryПредложение, recordStakingRewardPayout } from "./engine/treasury-governance.js";
import { runTrapКудаurnament } from "./traps/trap-engine.js";
import { createЛиквидностьAccess, authorizeЛиквидностьAction } from "./engine/liquidity-access.js";
import { createКудаkenСжиганиеPolicy, submitКудаkenСжигание } from "./engine/token-burn.js";
import { createStakingAccess, setStakingPeriod, submitStake, withdrawStake, earlyExitStake, getStakingVipStatus } from "./engine/staking-access.js";
import { createStakingRewards, previewStakingReward, claimStakingRewards } from "./engine/staking-rewards.js";
import "./style.css";

const app = document.querySelector("#app");
app.innerHTML = `
  <header><div class="eyebrow">ОФЛАЙН-ЛАБОРАТОРИЯ РЫНКА · V1.3.0</div><h1>SNIPER <span>TRAP</span> LAB</h1><p>Симуляция снайпер-ботов, настройка защитных правил и анализ ложных блокировок.</p></header>
  <main>
    <section class="panel controls">
      <h2>Настройка эксперимента</h2>
      <label>Виртуальные токены <output id="tokenOut">5</output><input id="tokens" type="range" min="1" max="5" value="5"></label>
      <label>Виртуальные боты <output id="botOut">500</output><input id="bots" type="range" min="10" max="5000" step="10" value="500"></label>
      <label>Начальная ликвидность (базовый актив)<input id="liquidity" type="number" min="10" max="100000" value="1000"></label>
      <label>Открытая комиссия AMM (б.п.)<input id="fee" type="number" min="0" max="999" value="30"></label>
      <label>Скрытая комиссия (б.п.)<input id="hiddenFee" type="number" min="0" max="999" value="50"></label>
      <label>Начальное значение генератора<input id="seed" type="number" value="42"></label>
      <h2 class="policy-title">Распределение казначейства (%)</h2>
      <p class="hint allocation-hint">Сумма всех четырёх долей должна составлять 100%.</p>
      <label>Ликвидность<input id="allocЛиквидность" type="number" min="0" max="100" step="0.1" value="40"></label>
      <label>Разработчики<input id="allocРазработчики" type="number" min="0" max="100" step="0.1" value="20"></label>
      <label>Сжигание<input id="allocСжигание" type="number" min="0" max="100" step="0.1" value="20"></label>
      <label>Резерв<input id="allocРезерв" type="number" min="0" max="100" step="0.1" value="20"></label>
      <div class="allocation-total">Всего распределено: <strong id="allocationКудаtal">100%</strong></div>
      <button id="run">Запустить симуляцию рынка</button>
      <h2 class="policy-title">Лаборатория защитных правил</h2>
      <label>Защита запуска (мс)<output id="guardOut">250</output><input id="guard" type="range" min="0" max="3000" step="50" value="250"></label>
      <label>Максимум покупок на один кошелёк<input id="ownerLimit" type="number" min="1" max="20" value="2"></label>
      <label>Пауза между действиями (мс)<output id="cooldownOut">350</output><input id="cooldown" type="range" min="0" max="3000" step="50" value="350"></label>
      <label>Максимальный размер покупки (в базовом активе)<input id="maxSize" type="number" min="0.1" max="100" step="0.1" value="5"></label>
      <button id="tournament" class="secondary">Запустить турнир защитных стратегий</button>
    </section>
    <section class="panel results">
      <div class="section-head"><h2>Симуляция рынка</h2><span class="pill">СИМУЛЯЦИЯ</span></div>
      <div class="metrics">
        <div><small>Исполнено сделок</small><strong id="executed">—</strong></div>
        <div><small>Чистый PnL</small><strong id="pnl">—</strong></div>
        <div><small>Боты в плюсе</small><strong id="winners">—</strong></div>
        <div><small>Оценка обнаружения</small><strong id="score">—</strong></div>
      </div>
      <div class="submetrics"><span>Покупки: <b id="buys">—</b></span><span>Продажи: <b id="sells">—</b></span><span>Открытые комиссии: <b id="visibleFees">—</b></span><span>Скрытые комиссии: <b id="hiddenFees">—</b></span><span>Всего комиссий: <b id="fees">—</b></span></div>
      <div class="divider"></div>
      <div class="section-head"><h2>Казначейство комиссий проекта</h2><span class="pill">СИМУЛЯЦИЯ VAULT</span></div>
      <div class="metrics treasury-metrics"><div><small>Баланс казначейства</small><strong id="treasuryBalance">—</strong></div><div><small>Доход от открытых комиссий</small><strong id="treasuryVisible">—</strong></div><div><small>Доход от скрытых комиссий</small><strong id="treasuryHidden">—</strong></div><div><small>Не распределено</small><strong id="treasuryНе распределено">—</strong></div></div>
      <h3>Баланс распределённых средств</h3><div class="metrics allocation-metrics"><div><small>Ликвидность</small><strong id="bucketЛиквидность">—</strong></div><div><small>Разработчики</small><strong id="bucketРазработчики">—</strong></div><div><small>Сжиганиеed</small><strong id="bucketСжигание">—</strong></div><div><small>Резерв</small><strong id="bucketРезерв">—</strong></div><div><small>Награды стейкинга</small><strong id="bucketStakingRewards">—</strong></div></div>
      <h3>Ручное управление казначейством</h3>
      <p class="hint">Перемещайте виртуальные средства между счетами. Общая сумма казначейства сохраняется; списание сверх баланса источника невозможно.</p>
      <div class="treasury-transfer">
        <label>Откуда<select id="transferОткуда"><option value="liquidity">Ликвидность</option><option value="developers">Разработчики</option><option value="burn">Сжигание</option><option value="reserve">Резерв</option></select></label>
        <label>Куда<select id="transferКуда"><option value="reserve">Резерв</option><option value="liquidity">Ликвидность</option><option value="developers">Разработчики</option><option value="burn">Сжигание</option><option value="stakingRewards">Награды стейкинга</option></select></label>
        <label>Reward token (when funding staking rewards)<select id="stakingFundingКудаken"><option value="">Run simulation first</option></select></label>
        <label>Сумма<input id="transferСумма" type="number" min="0.0001" step="any" placeholder="0.00"></label>
        <label>Роль инициатора<select id="transferProposer"><option value="treasurer">Казначей</option><option value="guardian-1">Страж 1</option><option value="guardian-2">Страж 2</option><option value="guardian-3">Страж 3</option></select></label>
        <button id="transferFunds" class="secondary">Запросить перевод</button>
      </div>
      <p id="transferStatus" class="hint" aria-live="polite">Run a simulation to initialize the treasury manager.</p>
      <div class="governance-panel">
      <h3>Управление казначейством</h3>
      <p class="hint">Choose the approval policy. Settings are applied when you run the next simulation. Отключён mode executes large transfers immediately; enabled modes require the selected quorum and timelock.</p>
      <label>Режим мультиподписи<select id="governanceMode"><option value="off">Отключён</option><option value="2of3" selected>2 из 3 стражей</option><option value="3of5">3 из 5 стражей</option><option value="4of5">4 из 5 стражей</option></select></label>
      <label>Порог крупного перевода (% казначейства)<input id="largeTransferPercent" type="number" min="0.1" max="100" step="0.1" value="10"></label>
      <label>Задержка блокировки (часы)<input id="timelockHours" type="number" min="0" max="8760" step="1" value="72"></label>
      <label>Предложение<select id="proposalSelect"><option value="">Нет предложений</option></select></label>
      <label>Подтверждающий страж<select id="approverSelect"></select></label>
      <div class="governance-actions"><button id="approveПредложение" class="secondary">Подтвердить</button><button id="executeПредложение" class="secondary">Исполнить, если готово</button><button id="cancelПредложение" class="danger">Отменить</button><button id="advanceClock" class="secondary">Advance clock +72h</button></div>
      <p id="governanceStatus" class="hint" aria-live="polite">Управление казначейством initialize after simulation.</p>
      </div>
      <div class="governance-panel">
        <h3>Ликвидность pool access</h3>
        <p class="hint">Optional restriction. In team-only mode, only listed team wallets may create pools or add liquidity. Buying and selling remain open to everyone. Applied on the next simulation run.</p>
        <label>Ликвидность access mode<select id="liquidityAccessMode"><option value="off" selected>Отключён — unrestricted</option><option value="team-only">Team only — pool creation and liquidity additions</option></select></label>
        <label>Белый список кошельков команды (по одному адресу в строке)<textarea id="teamWallets" rows="4" placeholder="EQ...&#10;UQ..."></textarea></label>
        <label>Адрес тестового кошелька<input id="accessTestWallet" type="text" placeholder="Enter a wallet address"></label>
        <label>Тестовое действие<select id="accessTestAction"><option value="create-pool">Создать пул</option><option value="add-liquidity">Добавить ликвидность</option><option value="buy">Купить токен</option><option value="sell">Продать токен</option></select></label>
        <button id="checkЛиквидностьAccess" class="secondary">Проверить виртуальное разрешение</button>
        <p id="liquidityAccessStatus" class="hint" aria-live="polite">Run a simulation to initialize this policy.</p>
        <h4>Ликвидность access audit</h4>
        <div class="table-wrap"><table><thead><tr><th>Action</th><th>Wallet</th><th>Result</th><th>Reason</th></tr></thead><tbody id="liquidityAccessAudit"><tr><td colspan="4">No access checks yet.</td></tr></tbody></table></div>
      </div>
      <div class="governance-panel">
        <h3>Кудаken burn access</h3>
        <p class="hint">Independent burn policy. In team-only mode, only wallets in the shared team allowlist may burn their simulated token holdings. Off disables burning. Supply here tracks the virtual bot holdings represented in this simulation.</p>
        <label>Сжигание access mode<select id="burnAccessMode"><option value="off" selected>Off — burning disabled</option><option value="team-only">Team only — allowlisted wallets</option></select></label>
        <label>Сжиганиеing wallet<input id="burnWallet" type="text" placeholder="Use a simulated bot wallet ID, e.g. bot-1"></label>
        <label>Кудаken<select id="burnКудаken"><option value="TOKEN-1">TOKEN-1</option></select></label>
        <label>Сжигание amount<input id="burnСумма" type="number" min="0.00000001" step="any" placeholder="Сумма to burn"></label>
        <button id="submitСжигание" class="secondary">Выполнить виртуальное сжигание</button>
        <p id="burnStatus" class="hint" aria-live="polite">Run a market simulation to initialize token balances.</p>
        <div class="metrics"><div><small>Учтённое предложение токена</small><strong id="burnSupply">—</strong></div><div><small>Всего сожжено</small><strong id="burnedКудаtal">—</strong></div></div>
        <h4>Кудаken burn audit</h4>
        <div class="table-wrap"><table><thead><tr><th>Wallet</th><th>Кудаken</th><th>Сумма</th><th>Result</th><th>Time</th></tr></thead><tbody id="burnAudit"><tr><td colspan="5">No burn attempts yet.</td></tr></tbody></table></div>
      </div>
      <div class="governance-panel">
        <h3>Доступ к стейкингу</h3>
        <p class="hint">Team wallets control periods. Everyone may stake while open. Rewards use simple APR from a finite reserve; principal unlocks after the configured lock period. All amounts and claims are simulated.</p>
        <label>Доступ к стейкингу mode<select id="stakingAccessMode"><option value="off" selected>Off — staking disabled</option><option value="team-only">Team controlled periods — all users may stake</option></select></label>
        <div class="governance-actions"><button id="openStakingPeriod" class="secondary">Открыть период</button><button id="closeStakingPeriod" class="danger">Закрыть период</button></div>
        <p id="stakingPeriodStatus" class="hint" aria-live="polite">Run a market simulation to initialize staking.</p>
        <h4>Уровни стейкинга</h4>
        <p class="hint">APR and lock periods are fixed by tier. Early exit returns principal minus the tier penalty. VIP-статус reflects the highest active tier.</p>
        <div class="table-wrap"><table><thead><tr><th>Tier</th><th>APR</th><th>Lock</th><th>Early exit fee</th><th>VIP</th></tr></thead><tbody><tr><td>Flex</td><td>3%</td><td>None</td><td>0%</td><td>Member</td></tr><tr><td>Silver</td><td>6%</td><td>30 days</td><td>5%</td><td>Silver</td></tr><tr><td>Gold</td><td>10%</td><td>90 days</td><td>10%</td><td>Gold</td></tr><tr><td>Diamond</td><td>15%</td><td>180 days</td><td>15%</td><td>Platinum</td></tr></tbody></table></div>
        <p class="hint">Резерв наград starts at zero. Fund it from the Treasury Резерв bucket using the governed transfer panel above.</p>
        <label>Кошелёк управляющего команды<input id="stakingManagerWallet" type="text" placeholder="Must be in the shared team allowlist"></label>
        <label>Кошелёк участника<input id="stakingWallet" type="text" placeholder="Simulated wallet, e.g. bot-1"></label>
        <label>Кудаken<select id="stakingКудаken"><option value="TOKEN-1">TOKEN-1</option></select></label>
        <label>Сумма<input id="stakingСумма" type="number" min="0.00000001" step="any" placeholder="Кудаken amount"></label>
        <label>Уровень стейкинга<select id="stakingTier"><option value="flex">Flex — 3% APR</option><option value="silver">Silver — 6% APR</option><option value="gold">Gold — 10% APR</option><option value="diamond">Diamond — 15% APR</option></select></label>
        <div class="governance-actions"><button id="submitStake" class="secondary">Внести в стейкинг</button><button id="withdrawStake" class="secondary">Вывести разблокированное</button><button id="earlyExitStake" class="danger">Выйти досрочно (со штрафом)</button><button id="claimStakingRewards" class="secondary">Получить награды</button></div>
        <div class="metrics"><div><small>Кудаtal staked</small><strong id="stakingКудаtal">—</strong></div><div><small>Депозит участника</small><strong id="stakingWalletКудаtal">—</strong></div><div><small>Неполученные награды</small><strong id="stakingRewardPreview">—</strong></div><div><small>Резерв наград</small><strong id="stakingРезерв">—</strong></div><div><small>Выплачено наград</small><strong id="stakingPaid">—</strong></div><div><small>VIP-статус</small><strong id="stakingVip">Member</strong></div><div><small>Early-exit penalties</small><strong id="stakingPenalties">0</strong></div></div>
        <h4>Журнал стейкинга</h4>
        <div class="table-wrap"><table><thead><tr><th>Action</th><th>Wallet</th><th>Кудаken</th><th>Сумма</th><th>Penalty</th><th>Returned</th><th>Result</th><th>Reason</th></tr></thead><tbody id="stakingAudit"><tr><td colspan="8">No staking actions yet.</td></tr></tbody></table></div>
      </div>
      <h3>Предложение & audit ledger</h3><div class="table-wrap"><table><thead><tr><th>ID</th><th>Transfer</th><th>Сумма</th><th>Proposer</th><th>Approvals</th><th>Status</th><th>Unlock</th></tr></thead><tbody id="proposalLedger"><tr><td colspan="7">Нет предложений.</td></tr></tbody></table></div>
      <h3>Governance audit log</h3><div class="table-wrap"><table><thead><tr><th>Предложение</th><th>Action</th><th>Actor</th><th>Time</th><th>Status</th></tr></thead><tbody id="governanceAudit"><tr><td colspan="5">No governance actions.</td></tr></tbody></table></div>
      <h3>История переводов</h3><div class="table-wrap"><table><thead><tr><th>#</th><th>Откуда</th><th>Куда</th><th>Сумма</th><th>Кудаtal after</th></tr></thead><tbody id="transferLedger"><tr><td colspan="5">No transfers yet.</td></tr></tbody></table></div>
      <h3>Реестр сбора комиссий</h3><div class="table-wrap"><table><thead><tr><th>#</th><th>Side</th><th>Wallet</th><th>Visible fee</th><th>Hidden fee</th><th>Кудаtal credit</th><th>Ликвидность</th><th>Разработчики</th><th>Сжигание</th><th>Резерв</th><th>Vault balance</th></tr></thead><tbody id="treasuryLedger"><tr><td colspan="11">Run a market simulation.</td></tr></tbody></table></div>
      <h3>Состояние рынков</h3><div id="markets" class="market-list"></div>
      <h3>Сигналы обнаружения</h3><ul id="signals"><li>Run an experiment to begin.</li></ul>
      <h3>Кудаp and bottom bot PnL</h3><div class="table-wrap"><table><thead><tr><th>Bot</th><th>Стратегия</th><th>Капитал</th><th>PnL</th><th>PnL %</th></tr></thead><tbody id="portfolios"></tbody></table></div>
      <div class="divider"></div>
      <div class="section-head"><h2>Trap tournament</h2><span class="pill">ЗАЩИТНАЯ МОДЕЛЬ</span></div>
      <p class="hint">Four synthetic attack patterns compete against the selected policy. All wallets and actions are fictional.</p>
      <div class="metrics">
        <div><small>Попытки</small><strong id="attempts">—</strong></div>
        <div><small>Заблокировано</small><strong id="blocked">—</strong></div>
        <div><small>Avg. sniper blocked</small><strong id="sniperBlock">—</strong></div>
        <div><small>Organic false positives</small><strong id="falsePositive">—</strong></div>
      </div>
      <h3>Сравнение сценариев</h3><div class="table-wrap"><table><thead><tr><th>Scenario</th><th>Попытки</th><th>Заблокировано</th><th>Sniper blocked</th><th>Organic false positives</th></tr></thead><tbody id="scenarios"><tr><td colspan="5">Run the trap tournament.</td></tr></tbody></table></div>
      <h3>Причины блокировки</h3><ul id="reasons"><li>No tournament results yet.</li></ul>
      <h3>Последние виртуальные сделки</h3><div class="table-wrap"><table><thead><tr><th>Side</th><th>Wallet</th><th>Кудаken</th><th>Задержка</th><th>Вход</th><th>Выход</th><th>Visible fee</th><th>Hidden fee</th></tr></thead><tbody id="events"></tbody></table></div>
    </section>
  </main>
  <footer>Только симуляция. Нет подключения кошельков, сетевых запросов, подписания или реальных транзакций.</footer>
`;

const $ = id => document.getElementById(id);
const fmt = value => Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
const pct = value => `${value.toFixed(1)}%`;
let treasuryManager = null;
let governanceState = null;
let liquidityAccessState = null;
let tokenBurnState = null;
let stakingState = null;
let stakingRewardsState = null;
let simulationClock = Date.now();
const bucketLabels = { liquidity: "Liquidity", developers: "Developers", burn: "Burn", reserve: "Reserve", stakingRewards: "Staking rewards" };
function renderTreasuryManager() {
  if (!treasuryManager) return;
  for (const key of Object.keys(bucketLabels)) $(`bucket${key[0].toUpperCase()}${key.slice(1)}`).textContent = fmt(treasuryManager.balances[key]);
  $("treasuryBalance").textContent = fmt(treasuryManager.total);
  $("transferLedger").innerHTML = treasuryManager.ledger.slice().reverse().map(entry => `<tr><td>${entry.id}</td><td>${bucketLabels[entry.from]}</td><td>${(entry.to === "paid" ? "Paid out" : bucketLabels[entry.to])}</td><td>${fmt(entry.amount)}</td><td>${fmt(entry.totalAfter)}</td></tr>`).join("") || '<tr><td colspan="5">No transfers yet.</td></tr>';
  renderGovernance();
}
function renderLiquidityAccessAudit() {
  if (!liquidityAccessState) return;
  $("liquidityAccessAudit").innerHTML = liquidityAccessState.auditLog.slice().reverse().map(entry =>
    '<tr><td>' + entry.action + '</td><td>' + entry.wallet + '</td><td class="' + (entry.allowed ? "positive" : "negative") + '">' + (entry.allowed ? "Allowed" : "Blocked") + '</td><td>' + entry.reason + '</td></tr>'
  ).join("") || '<tr><td colspan="4">No access checks yet.</td></tr>';
}
function renderTokenBurn() {
  if (!tokenBurnState) return;
  const tokenId = $("burnToken").value;
  $("burnSupply").textContent = fmt(tokenBurnState.totalSupply[tokenId] ?? 0);
  $("burnedTotal").textContent = fmt(tokenBurnState.burnedAmount[tokenId] ?? 0);
  $("burnAudit").innerHTML = tokenBurnState.auditLog.slice().reverse().map(entry =>
    '<tr><td>' + entry.wallet + '</td><td>' + entry.tokenId + '</td><td>' + fmt(entry.amount) + '</td><td class="' + (entry.allowed ? "positive" : "negative") + '">' + (entry.allowed ? "Burned" : "Blocked") + '</td><td>' + new Date(entry.at).toLocaleString() + '</td></tr>'
  ).join("") || '<tr><td colspan="5">No burn attempts yet.</td></tr>';
}
function renderGovernance() {
  if (!governanceState) return;
  const proposals = governanceState.proposals;
  $("proposalSelect").innerHTML = proposals.length ? proposals.map(p => '<option value="' + p.id + '">#' + p.id + ' · ' + bucketLabels[p.from] + ' → ' + bucketLabels[p.to] + ' · ' + p.status + '</option>').join("") : '<option value="">No proposals</option>';
  $("governanceAudit").innerHTML = governanceState.auditLog.slice().reverse().map(entry => '<tr><td>#' + entry.id + '</td><td>' + entry.action + '</td><td>' + entry.actor + '</td><td>' + new Date(entry.at).toLocaleString() + '</td><td>' + entry.status + '</td></tr>').join("") || '<tr><td colspan="5">No governance actions.</td></tr>';
    const required = governanceState.config.requiredApprovals;
  $("proposalLedger").innerHTML = proposals.slice().reverse().map(p => '<tr><td>' + p.id + '</td><td>' + bucketLabels[p.from] + ' → ' + bucketLabels[p.to] + '</td><td>' + fmt(p.amount) + '</td><td>' + p.proposer + '</td><td>' + p.approvals.length + '/' + required + '</td><td>' + p.status + '</td><td>' + (p.large && p.status === "pending" ? new Date(p.executeAfter).toLocaleString() : "Immediate") + '</td></tr>').join("") || '<tr><td colspan="7">No proposals.</td></tr>';
  const guardians = governanceState.config.approvers;
  $("approverSelect").innerHTML = guardians.map(id => '<option value="' + id + '">' + id.replace("guardian-", "Guardian ") + '</option>').join("");
  $("transferProposer").innerHTML = '<option value="treasurer">Treasurer</option>' + guardians.map(id => '<option value="' + id + '">' + id.replace("guardian-", "Guardian ") + '</option>').join("");
  $("approveProposal").disabled = required === 0;
  $("cancelProposal").disabled = required === 0;
  $("governanceStatus").textContent = "Mode: " + governanceState.config.mode + " · quorum: " + required + "/" + guardians.length + " · threshold: " + governanceState.config.largeTransferPercent + "% · delay: " + (governanceState.config.delayMs / 3600000) + "h.";
}
const allocationIds = { liquidity: "allocLiquidity", developers: "allocDevelopers", burn: "allocBurn", reserve: "allocReserve" };
function readAllocation() { return Object.fromEntries(Object.entries(allocationIds).map(([key,id]) => [key, Number($(id).value)])); }
function updateAllocationTotal() { const total = Object.values(readAllocation()).reduce((sum,value) => sum + value, 0); $("allocationTotal").textContent = `${total.toFixed(1)}%`; $("allocationTotal").classList.toggle("invalid", Math.abs(total - 100) > 1e-9); }
Object.values(allocationIds).forEach(id => $(id).addEventListener("input", updateAllocationTotal));
updateAllocationTotal();
$("tokens").addEventListener("input", () => $("tokenOut").textContent = $("tokens").value);
$("bots").addEventListener("input", () => $("botOut").textContent = $("bots").value);
$("guard").addEventListener("input", () => $("guardOut").textContent = $("guard").value);
$("cooldown").addEventListener("input", () => $("cooldownOut").textContent = $("cooldown").value);

$("run").addEventListener("click", () => {
  try {
    const result = runSimulation({
      tokenCount: Number($("tokens").value), botCount: Number($("bots").value),
      initialLiquidity: Number($("liquidity").value), feeBps: Number($("fee").value), hiddenFeeBps: Number($("hiddenFee").value),
      treasuryAllocation: readAllocation(), seed: Number($("seed").value)
    });
    governanceState = createTreasuryGovernance(result.treasury.buckets, { mode: $("governanceMode").value, largeTransferPercent: Number($("largeTransferPercent").value), delayMs: Number($("timelockHours").value) * 60 * 60 * 1000 });
    liquidityAccessState = createLiquidityAccess({
      mode: $("liquidityAccessMode").value,
      teamWallets: $("teamWallets").value.split(/\r?\n/).map(wallet => wallet.trim()).filter(Boolean)
    });
    $("liquidityAccessStatus").textContent = "Policy initialized: " + liquidityAccessState.config.mode + " · " + liquidityAccessState.config.teamWallets.length + " team wallet(s).";
    renderLiquidityAccessAudit();
    const simulatedBalances = Object.fromEntries(result.bots.map(bot => [bot.id, bot.holdings]));
    tokenBurnState = createTokenBurnPolicy({
      mode: $("burnAccessMode").value,
      teamWallets: $("teamWallets").value.split(/\r?\n/).map(wallet => wallet.trim()).filter(Boolean),
      balances: simulatedBalances
    });
    const tokenIds = [...new Set(Object.values(simulatedBalances).flatMap(tokens => Object.keys(tokens)))].sort();
    $("burnToken").innerHTML = tokenIds.map(tokenId => '<option value="' + tokenId + '">' + tokenId + '</option>').join("") || '<option value="">No held tokens</option>';
    renderTokenBurn();
    $("burnStatus").textContent = "Burn policy initialized: " + tokenBurnState.config.mode + ". Shared team allowlist contains " + tokenBurnState.config.teamWallets.length + " wallet(s).";
    const stakingBalances = Object.fromEntries(result.bots.map(bot => [bot.id, bot.holdings]));
    stakingState = createStakingAccess({
      mode: $("stakingAccessMode").value,
      teamWallets: $("teamWallets").value.split(/\r?\n/).map(wallet => wallet.trim()).filter(Boolean),
      balances: stakingBalances,
      lockPeriodMs: 0
    });
    const stakingTokenIds = [...new Set(Object.values(stakingBalances).flatMap(tokens => Object.keys(tokens)))].sort();
    $("stakingToken").innerHTML = stakingTokenIds.map(tokenId => '<option value="' + tokenId + '">' + tokenId + '</option>').join("") || '<option value="">No held tokens</option>';
    stakingRewardsState = createStakingRewards({
      aprBps: 500,
      lockPeriodMs: 0,
      reserveByToken: Object.fromEntries(stakingTokenIds.map(tokenId => [tokenId, 0]))
    });
    $("stakingFundingToken").innerHTML = stakingTokenIds.map(tokenId => '<option value="' + tokenId + '">' + tokenId + '</option>').join("") || '<option value="">No tokens</option>';
    $("stakingPeriodStatus").textContent = "Staking initialized: " + stakingState.config.mode + " · period closed · " + stakingState.config.teamWallets.length + " team wallet(s).";
    renderStaking();
    treasuryManager = governanceState.treasury;
    simulationClock = Date.now();
    $("transferStatus").textContent = "Treasury initialized. Transfers are virtual and recorded in the ledger.";
    $("transferAmount").value = "";
    renderTreasuryManager();
    $("executed").textContent = result.executed.toLocaleString();
    $("pnl").textContent = fmt(result.summary.totalPnl);
    $("winners").textContent = `${result.summary.profitableBots} / ${result.botCount}`;
    $("score").textContent = result.detection.score + "/100";
    $("buys").textContent = result.summary.buyCount;
    $("sells").textContent = result.summary.sellCount;
    $("fees").textContent = fmt(result.summary.feesQuoteEquivalent);
    $("visibleFees").textContent = fmt(result.summary.visibleFeesQuoteEquivalent);
    $("hiddenFees").textContent = fmt(result.summary.hiddenFeesQuoteEquivalent);
    $("treasuryBalance").textContent = fmt(result.treasury.balance);
    $("treasuryVisible").textContent = fmt(result.treasury.visibleFees);
    $("treasuryHidden").textContent = fmt(result.treasury.hiddenFees);
    $("treasuryUnallocated").textContent = fmt(result.treasury.unallocated);
    $("bucketLiquidity").textContent = fmt(result.treasury.buckets.liquidity);
    $("bucketDevelopers").textContent = fmt(result.treasury.buckets.developers);
    $("bucketBurn").textContent = fmt(result.treasury.buckets.burn);
    $("bucketReserve").textContent = fmt(result.treasury.buckets.reserve);
    $("treasuryLedger").innerHTML = result.treasury.ledger.slice(-30).reverse().map(e => `<tr><td>${e.id}</td><td>${e.side.toUpperCase()}</td><td>${e.walletId}</td><td>${fmt(e.visibleFee)}</td><td>${fmt(e.hiddenFee)}</td><td>${fmt(e.totalFee)}</td><td>${fmt(e.allocation.liquidity)}</td><td>${fmt(e.allocation.developers)}</td><td>${fmt(e.allocation.burn)}</td><td>${fmt(e.allocation.reserve)}</td><td>${fmt(e.balanceAfter)}</td></tr>`).join("") || "<tr><td colspan=\"11\">No fee income collected.</td></tr>";
    $("markets").innerHTML = result.markets.map(m => `<div class="market"><b>${m.tokenId}</b><span>Start: ${m.initialPrice.toFixed(6)}</span><span>Final: ${m.spotPrice.toFixed(6)}</span><span>Quote reserve: ${fmt(m.quoteReserve)}</span></div>`).join("");
    $("signals").innerHTML = result.detection.signals.length ? result.detection.signals.map(s => `<li>${s}</li>`).join("") : "<li>No high-intensity signals detected.</li>";
    const ranked = [...result.bots].sort((a,b) => b.pnl - a.pnl);
    const selected = [...ranked.slice(0, 8), ...ranked.slice(-5).reverse()];
    $("portfolios").innerHTML = selected.map(b => `<tr><td>${b.id}</td><td>${b.type}</td><td>${fmt(b.equity)}</td><td class="${b.pnl >= 0 ? "positive" : "negative"}">${fmt(b.pnl)}</td><td>${b.pnlPct.toFixed(2)}%</td></tr>`).join("");
    $("events").innerHTML = result.events.slice(-30).reverse().map(e => `<tr><td>${e.side.toUpperCase()}</td><td>${e.walletId}</td><td>${e.tokenId}</td><td>${e.delayMs} ms</td><td>${fmt(e.amountIn)}</td><td>${fmt(e.amountOut)}</td><td>${fmt(e.fee)}</td><td>${fmt(e.hiddenFee)} (${fmt(e.hiddenFeeQuoteEquivalent)} quote)</td></tr>`).join("");
  } catch (error) { alert(error.message); }
});


$("transferFunds").addEventListener("click", () => {
  try {
    if (!treasuryManager) throw new Error("Run a market simulation first.");
    if (!governanceState) throw new Error("Run a market simulation first.");
    governanceState = submitGovernedTransfer(governanceState, {
      from: $("transferFrom").value,
      to: $("transferTo").value,
      tokenId: $("transferTo").value === "stakingRewards" ? $("stakingFundingToken").value : undefined,
      amount: Number($("transferAmount").value),
      proposer: $("transferProposer").value,
      now: simulationClock
    });
    treasuryManager = governanceState.treasury;
    if ($("transferTo").value === "stakingRewards" && $("stakingFundingToken").value) {
      stakingRewardsState.reserveByToken[$("stakingFundingToken").value] = governanceState.stakingRewardReserves[$("stakingFundingToken").value] ?? 0;
      renderStaking();
    }
    renderTreasuryManager();
    const latest = governanceState.proposals[governanceState.proposals.length - 1];
    $("transferStatus").textContent = latest.status === "pending" ? "Large transfer queued as proposal #" + latest.id + "; awaiting approvals and timelock." : latest.to === "stakingRewards" ? "Reward reserve funded for " + latest.tokenId + ". Treasury value moved from Reserve to Staking rewards." : "Transfer executed immediately. Treasury total is unchanged.";
    $("transferAmount").value = "";
  } catch (error) {
    $("transferStatus").textContent = error.message;
  }
});

$("checkLiquidityAccess").addEventListener("click", () => {
  try {
    if (!liquidityAccessState) throw new Error("Run a market simulation first.");
    const result = authorizeLiquidityAction(liquidityAccessState, {
      action: $("accessTestAction").value,
      wallet: $("accessTestWallet").value,
      now: simulationClock
    });
    liquidityAccessState = result.state;
    $("liquidityAccessStatus").textContent = (result.allowed ? "ALLOWED — " : "BLOCKED — ") + result.reason;
    renderLiquidityAccessAudit();
  } catch (error) {
    $("liquidityAccessStatus").textContent = error.message;
  }
});

function renderStaking() {
  if (!stakingState) return;
  const tokenId = $("stakingToken").value;
  const wallet = $("stakingWallet").value.trim();
  $("stakingTotal").textContent = fmt(stakingState.totalStaked[tokenId] ?? 0);
  $("stakingWalletTotal").textContent = fmt(stakingState.staked[wallet]?.[tokenId] ?? 0);
  const rewardPreview = stakingRewardsState ? previewStakingReward(stakingState, stakingRewardsState, { wallet, tokenId, now: simulationClock }) : { accrued: 0, reserve: 0 };
  $("stakingRewardPreview").textContent = fmt(rewardPreview.accrued);
  $("stakingReserve").textContent = fmt(governanceState?.stakingRewardReserves[tokenId] ?? 0);
  $("stakingPaid").textContent = fmt(stakingRewardsState?.paidByToken[tokenId] ?? 0);
  $("stakingVip").textContent = getStakingVipStatus(stakingState, wallet).level;
  $("stakingPenalties").textContent = fmt(stakingState.penaltiesByToken?.[tokenId] ?? 0);
  $("stakingPeriodStatus").textContent = "Mode: " + stakingState.config.mode + " · period: " + stakingState.period.status + " · team controls period; all wallets may stake while open.";
  $("openStakingPeriod").disabled = !stakingState || stakingState.config.mode === "off" || stakingState.period.status === "open";
  $("closeStakingPeriod").disabled = !stakingState || stakingState.period.status === "closed";
  $("stakingAudit").innerHTML = stakingState.auditLog.slice().reverse().map(entry =>
    '<tr><td>' + entry.action + '</td><td>' + entry.wallet + '</td><td>' + (entry.tokenId || "—") + '</td><td>' + (entry.amount === undefined ? "—" : fmt(entry.amount)) + '</td><td>' + (entry.penalty === undefined ? "—" : fmt(entry.penalty)) + '</td><td>' + (entry.returned === undefined ? "—" : fmt(entry.returned)) + '</td><td class="' + (entry.allowed ? "positive" : "negative") + '">' + (entry.allowed ? "Allowed" : "Blocked") + '</td><td>' + entry.reason + '</td></tr>'
  ).join("") || '<tr><td colspan="8">No staking actions yet.</td></tr>';
}
function updateStaking(action) {
  try {
    if (!stakingState) throw new Error("Run a market simulation first.");
    const result = setStakingPeriod(stakingState, { action, wallet: $("stakingManagerWallet").value, now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodStatus").textContent = (result.allowed ? "SUCCESS — " : "BLOCKED — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodStatus").textContent = error.message; }
}
$("openStakingPeriod").addEventListener("click", () => updateStaking("open"));
$("closeStakingPeriod").addEventListener("click", () => updateStaking("close"));
$("stakingWallet").addEventListener("input", renderStaking);
$("stakingToken").addEventListener("change", renderStaking);
$("submitStake").addEventListener("click", () => {
  try {
    if (!stakingState) throw new Error("Run a market simulation first.");
    const result = submitStake(stakingState, { wallet: $("stakingWallet").value, tokenId: $("stakingToken").value, amount: Number($("stakingAmount").value), tierId: $("stakingTier").value, now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodStatus").textContent = (result.allowed ? "STAKE ACCEPTED — " : "STAKE BLOCKED — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodStatus").textContent = error.message; }
});
$("claimStakingRewards").addEventListener("click", () => {
  try {
    if (!stakingState || !stakingRewardsState) throw new Error("Run a market simulation first.");
    const result = claimStakingRewards(stakingState, stakingRewardsState, { wallet: $("stakingWallet").value, tokenId: $("stakingToken").value, now: simulationClock });
    if (result.allowed) {
      governanceState = recordStakingRewardPayout(governanceState, { tokenId: $("stakingToken").value, amount: result.entry.amount, now: simulationClock });
      treasuryManager = governanceState.treasury;
      renderTreasuryManager();
    }
    stakingState = result.stakingState;
    stakingRewardsState = result.rewardsState;
    $("stakingPeriodStatus").textContent = (result.allowed ? "REWARDS CLAIMED — " : "CLAIM BLOCKED — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodStatus").textContent = error.message; }
});
$("withdrawStake").addEventListener("click", () => {
  try {
    if (!stakingState) throw new Error("Run a market simulation first.");
    const result = withdrawStake(stakingState, { wallet: $("stakingWallet").value, tokenId: $("stakingToken").value, amount: Number($("stakingAmount").value), now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodStatus").textContent = (result.allowed ? "WITHDRAWAL ACCEPTED — " : "WITHDRAWAL BLOCKED — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodStatus").textContent = error.message; }
});
$("earlyExitStake").addEventListener("click", () => {
  try {
    if (!stakingState) throw new Error("Run a market simulation first.");
    const result = earlyExitStake(stakingState, { wallet: $("stakingWallet").value, tokenId: $("stakingToken").value, amount: Number($("stakingAmount").value), now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodStatus").textContent = (result.allowed ? "EARLY EXIT — " : "EARLY EXIT BLOCKED — ") + result.reason + (result.allowed ? " · penalty: " + fmt(result.entry.penalty) + " · returned: " + fmt(result.entry.returned) : "");
    renderStaking();
  } catch (error) { $("stakingPeriodStatus").textContent = error.message; }
});
$("burnToken").addEventListener("change", renderTokenBurn);
$("submitBurn").addEventListener("click", () => {
  try {
    if (!tokenBurnState) throw new Error("Run a market simulation first.");
    const result = submitTokenBurn(tokenBurnState, {
      wallet: $("burnWallet").value,
      tokenId: $("burnToken").value,
      amount: Number($("burnAmount").value),
      now: simulationClock
    });
    tokenBurnState = result.state;
    $("burnStatus").textContent = (result.allowed ? "BURN ACCEPTED — " : "BURN BLOCKED — ") + result.reason;
    renderTokenBurn();
  } catch (error) {
    $("burnStatus").textContent = error.message;
  }
});
function selectedProposalId() { const value = Number($("proposalSelect").value); return Number.isInteger(value) && value > 0 ? value : null; }
$("approveProposal").addEventListener("click", () => {
  try { const proposalId = selectedProposalId(); if (!governanceState || !proposalId) throw new Error("Select a proposal first.");
    governanceState = approveTreasuryProposal(governanceState, { proposalId, approver: $("approverSelect").value, now: simulationClock });
    renderTreasuryManager(); $("governanceStatus").textContent = "Approval recorded in the audit log."; }
  catch (error) { $("governanceStatus").textContent = error.message; }
});
$("executeProposal").addEventListener("click", () => {
  try { const proposalId = selectedProposalId(); if (!governanceState || !proposalId) throw new Error("Select a proposal first.");
    governanceState = executeTreasuryProposal(governanceState, { proposalId, now: simulationClock }); treasuryManager = governanceState.treasury;
    const executedProposal = governanceState.proposals.find(proposal => proposal.id === proposalId);
    if (executedProposal?.to === "stakingRewards") {
      stakingRewardsState.reserveByToken[executedProposal.tokenId] = governanceState.stakingRewardReserves[executedProposal.tokenId] ?? 0;
      renderStaking();
    }
    renderTreasuryManager(); $("governanceStatus").textContent = "Proposal executed. Treasury balances updated."; }
  catch (error) { $("governanceStatus").textContent = error.message; }
});
$("cancelProposal").addEventListener("click", () => {
  try { const proposalId = selectedProposalId(); if (!governanceState || !proposalId) throw new Error("Select a proposal first.");
    governanceState = cancelTreasuryProposal(governanceState, { proposalId, actor: $("approverSelect").value, now: simulationClock });
    renderTreasuryManager(); $("governanceStatus").textContent = "Proposal cancelled. Reserved funds released."; }
  catch (error) { $("governanceStatus").textContent = error.message; }
});
$("advanceClock").addEventListener("click", () => { const hours = governanceState ? governanceState.config.delayMs / 3600000 : 72; simulationClock += (governanceState ? governanceState.config.delayMs : 72 * 60 * 60 * 1000); $("governanceStatus").textContent = "Simulation clock advanced " + hours + " hours. Sandbox only; no real-world waiting occurred."; });
$("tournament").addEventListener("click", () => {
  try {
    const result = runTrapTournament({
      seed: Number($("seed").value), botCount: Number($("bots").value),
      policy: {
        launchGuardMs: Number($("guard").value),
        maxBuysPerOwner: Number($("ownerLimit").value),
        cooldownMs: Number($("cooldown").value),
        maxBuySize: Number($("maxSize").value)
      }
    });
    $("attempts").textContent = result.totals.attempted.toLocaleString();
    $("blocked").textContent = result.totals.blocked.toLocaleString();
    $("sniperBlock").textContent = pct(result.totals.averageSniperBlockRatePct);
    $("falsePositive").textContent = pct(result.totals.averageOrganicFalsePositivePct);
    $("scenarios").innerHTML = result.scenarios.map(s => `<tr><td>${s.label}</td><td>${s.attempted}</td><td>${s.blocked}</td><td>${pct(s.sniperBlockRatePct)}</td><td>${pct(s.organicFalsePositivePct)}</td></tr>`).join("");
    const totals = result.scenarios.reduce((a,s) => ({
      launchGuard:a.launchGuard+s.launchGuard, ownerLimit:a.ownerLimit+s.ownerLimit,
      cooldown:a.cooldown+s.cooldown, sizeLimit:a.sizeLimit+s.sizeLimit
    }), {launchGuard:0,ownerLimit:0,cooldown:0,sizeLimit:0});
    $("reasons").innerHTML = Object.entries(totals).map(([k,v]) => `<li>${({launchGuard:"Launch guard",ownerLimit:"Owner action limit",cooldown:"Cooldown",sizeLimit:"Maximum buy size"})[k]}: ${v.toLocaleString()}</li>`).join("");
  } catch (error) { alert(error.message); }
});
$("run").click();
$("tournament").click();
