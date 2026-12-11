import { runSimulation } from "./engine/simulator.js";
import { createTreasuryGovernance, submitGovernedПеревод, approveTreasuryПредложение, executeTreasuryПредложение, cancelTreasuryПредложение, recordStakingRewardPayout } from "./engine/treasury-governance.js";
import { runTrapКудаurnament } from "./traps/trap-engine.js";
import { createЛиквидностьAccess, authorizeЛиквидностьДействие } from "./engine/liquidity-access.js";
import { createКудаkenСжиганиеPolicy, submitКудаkenСжигание } from "./engine/token-burn.js";
import { createStakingAccess, setStakingPeriod, submitStake, withdrawStake, earlyExitStake, getStakingVipСтатус } from "./engine/staking-access.js";
import { createStakingRewards, previewStakingReward, claimStakingRewards } from "./engine/staking-rewards.js";
import "./style.css";

const app = document.querySelector("№app");
app.innerHTML = `
  <header><div class="eyebrow">ОФЛАЙН-ЛАБОРАТОРИЯ РЫНКА · V1.4.0</div><h1>SNIPER <span>TRAP</span> LAB</h1><p>Симуляция снайпер-ботов, настройка защитных правил и анализ ложных блокировок.</p></header>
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
        <label>Токен награды (при пополнении стейкинга)<select id="stakingFundingКудаken"><option value="">Сначала запустите симуляцию</option></select></label>
        <label>Сумма<input id="transferСумма" type="number" min="0.0001" step="any" placeholder="0.00"></label>
        <label>Роль инициатора<select id="transferИнициатор"><option value="treasurer">Казначей</option><option value="guardian-1">Страж 1</option><option value="guardian-2">Страж 2</option><option value="guardian-3">Страж 3</option></select></label>
        <button id="transferFunds" class="secondary">Запросить перевод</button>
      </div>
      <p id="transferСтатус" class="hint" aria-live="polite">Запустите симуляцию, чтобы инициализировать управление казначейством.</p>
      <div class="governance-panel">
      <h3>Управление казначейством</h3>
      <p class="hint">Выберите правила подтверждения. Настройки применятся при следующем запуске симуляции. В отключённом режиме крупные переводы выполняются сразу; в остальных режимах нужны заданный кворум и задержка.</p>
      <label>Режим мультиподписи<select id="governanceMode"><option value="off">Отключён</option><option value="2of3" selected>2 из 3 стражей</option><option value="3of5">3 из 5 стражей</option><option value="4of5">4 из 5 стражей</option></select></label>
      <label>Порог крупного перевода (% казначейства)<input id="largeПереводPercent" type="number" min="0.1" max="100" step="0.1" value="10"></label>
      <label>Задержка блокировки (часы)<input id="timelockHours" type="number" min="0" max="8760" step="1" value="72"></label>
      <label>Предложение<select id="proposalSelect"><option value="">Нет предложений</option></select></label>
      <label>Подтверждающий страж<select id="approverSelect"></select></label>
      <div class="governance-actions"><button id="approveПредложение" class="secondary">Подтвердить</button><button id="executeПредложение" class="secondary">Исполнить, если готово</button><button id="cancelПредложение" class="danger">Отменить</button><button id="advanceClock" class="secondary">Перемотать время на +72 ч</button></div>
      <p id="governanceСтатус" class="hint" aria-live="polite">Управление казначейством initialize after simulation.</p>
      </div>
      <div class="governance-panel">
        <h3>Ликвидность pool access</h3>
        <p class="hint">Необязательное ограничение. В режиме «Только команда» создавать пулы и добавлять ликвидность могут только указанные кошельки. Покупка и продажа остаются открытыми для всех. Применяется при следующем запуске симуляции.</p>
        <label>Ликвидность access mode<select id="liquidityAccessMode"><option value="off" selected>Отключён — unrestricted</option><option value="team-only">Только команда — создание пулов и добавление ликвидности</option></select></label>
        <label>Белый список кошельков команды (по одному адресу в строке)<textarea id="teamКошелёкs" rows="4" placeholder="EQ...&№10;UQ..."></textarea></label>
        <label>Адрес тестового кошелька<input id="accessTestКошелёк" type="text" placeholder="Введите адрес кошелька"></label>
        <label>Тестовое действие<select id="accessTestДействие"><option value="create-pool">Создать пул</option><option value="add-liquidity">Добавить ликвидность</option><option value="buy">Купить токен</option><option value="sell">Продать токен</option></select></label>
        <button id="checkЛиквидностьAccess" class="secondary">Проверить виртуальное разрешение</button>
        <p id="liquidityAccessСтатус" class="hint" aria-live="polite">Запустите симуляцию для инициализации этого правила.</p>
        <h4>Ликвидность access audit</h4>
        <div class="table-wrap"><table><thead><tr><th>Действие</th><th>Кошелёк</th><th>Результат</th><th>Причина</th></tr></thead><tbody id="liquidityAccessAudit"><tr><td colspan="4">Проверок доступа пока нет.</td></tr></tbody></table></div>
      </div>
      <div class="governance-panel">
        <h3>Кудаken burn access</h3>
        <p class="hint">Отдельное правило сжигания. В режиме «Только команда» сжигать виртуальные токены могут только кошельки из общего белого списка команды. В режиме «Отключён» сжигание запрещено. Здесь учитываются только виртуальные балансы ботов этой симуляции.</p>
        <label>Сжигание access mode<select id="burnAccessMode"><option value="off" selected>Отключён — сжигание запрещено</option><option value="team-only">Только команда — кошельки из белого списка</option></select></label>
        <label>Сжиганиеing wallet<input id="burnКошелёк" type="text" placeholder="Укажите ID виртуального кошелька бота, например bot-1"></label>
        <label>Кудаken<select id="burnКудаken"><option value="TOKEN-1">TOKEN-1</option></select></label>
        <label>Сжигание amount<input id="burnСумма" type="number" min="0.00000001" step="any" placeholder="Сумма to burn"></label>
        <button id="submitСжигание" class="secondary">Выполнить виртуальное сжигание</button>
        <p id="burnСтатус" class="hint" aria-live="polite">Запустите симуляцию рынка для инициализации балансов токенов.</p>
        <div class="metrics"><div><small>Учтённое предложение токена</small><strong id="burnSupply">—</strong></div><div><small>Всего сожжено</small><strong id="burnedКудаtal">—</strong></div></div>
        <h4>Кудаken burn audit</h4>
        <div class="table-wrap"><table><thead><tr><th>Кошелёк</th><th>Кудаken</th><th>Сумма</th><th>Результат</th><th>Время</th></tr></thead><tbody id="burnAudit"><tr><td colspan="5">Попыток сжигания пока нет.</td></tr></tbody></table></div>
      </div>
      <div class="governance-panel">
        <h3>Доступ к стейкингу</h3>
        <p class="hint">Кошельки команды управляют периодами. Пока период открыт, стейкать могут все. Награды рассчитываются по простой годовой ставке APR и ограничены резервом; основной депозит разблокируется после срока блокировки. Все суммы и выплаты виртуальные.</p>
        <label>Доступ к стейкингу mode<select id="stakingAccessMode"><option value="off" selected>Отключён — стейкинг запрещён</option><option value="team-only">Периоды контролирует команда — стейкать могут все</option></select></label>
        <div class="governance-actions"><button id="openStakingPeriod" class="secondary">Открыть период</button><button id="closeStakingPeriod" class="danger">Закрыть период</button></div>
        <p id="stakingPeriodСтатус" class="hint" aria-live="polite">Запустите симуляцию рынка для инициализации стейкинга.</p>
        <h4>Уровни стейкинга</h4>
        <p class="hint">APR и срок блокировки заданы для каждого уровня. При досрочном выходе возвращается депозит за вычетом штрафа. VIP-статус определяется по наивысшему активному уровню.</p>
        <div class="table-wrap"><table><thead><tr><th>Уровень</th><th>APR</th><th>Блокировка</th><th>Штраф за досрочный выход</th><th>VIP</th></tr></thead><tbody><tr><td>Flex</td><td>3%</td><td>Нет</td><td>0%</td><td>Участник</td></tr><tr><td>Silver</td><td>6%</td><td>30 days</td><td>5%</td><td>Silver</td></tr><tr><td>Gold</td><td>10%</td><td>90 days</td><td>10%</td><td>Gold</td></tr><tr><td>Diamond</td><td>15%</td><td>180 days</td><td>15%</td><td>Platinum</td></tr></tbody></table></div>
        <p class="hint">Резерв наград starts at zero. Fund it from the Treasury Резерв bucket using the governed transfer panel above.</p>
        <label>Кошелёк управляющего команды<input id="stakingManagerКошелёк" type="text" placeholder="Должен быть в общем белом списке команды"></label>
        <label>Кошелёк участника<input id="stakingКошелёк" type="text" placeholder="Виртуальный кошелёк, например bot-1"></label>
        <label>Кудаken<select id="stakingКудаken"><option value="TOKEN-1">TOKEN-1</option></select></label>
        <label>Сумма<input id="stakingСумма" type="number" min="0.00000001" step="any" placeholder="Кудаken amount"></label>
        <label>Уровень стейкинга<select id="stakingУровень"><option value="flex">Flex — 3% годовых</option><option value="silver">Silver — 6% годовых</option><option value="gold">Gold — 10% годовых</option><option value="diamond">Diamond — 15% годовых</option></select></label>
        <div class="governance-actions"><button id="submitStake" class="secondary">Внести в стейкинг</button><button id="withdrawStake" class="secondary">Вывести разблокированное</button><button id="earlyExitStake" class="danger">Выйти досрочно (со штрафом)</button><button id="claimStakingRewards" class="secondary">Получить награды</button></div>
        <div class="metrics"><div><small>Кудаtal staked</small><strong id="stakingКудаtal">—</strong></div><div><small>Депозит участника</small><strong id="stakingКошелёкКудаtal">—</strong></div><div><small>Неполученные награды</small><strong id="stakingRewardPreview">—</strong></div><div><small>Резерв наград</small><strong id="stakingРезерв">—</strong></div><div><small>Выплачено наград</small><strong id="stakingPaid">—</strong></div><div><small>VIP-статус</small><strong id="stakingVip">Участник</strong></div><div><small>Штрафы за досрочный выход</small><strong id="stakingPenalties">0</strong></div></div>
        <h4>Журнал стейкинга</h4>
        <div class="table-wrap"><table><thead><tr><th>Действие</th><th>Кошелёк</th><th>Кудаken</th><th>Сумма</th><th>Penalty</th><th>Returned</th><th>Результат</th><th>Причина</th></tr></thead><tbody id="stakingAudit"><tr><td colspan="8">Действий стейкинга пока нет.</td></tr></tbody></table></div>
      </div>
      <h3>Предложение & audit ledger</h3><div class="table-wrap"><table><thead><tr><th>ID</th><th>Перевод</th><th>Сумма</th><th>Инициатор</th><th>Подтверждения</th><th>Статус</th><th>Разблокировка</th></tr></thead><tbody id="proposalLedger"><tr><td colspan="7">Нет предложений.</td></tr></tbody></table></div>
      <h3>Журнал аудита управления</h3><div class="table-wrap"><table><thead><tr><th>Предложение</th><th>Действие</th><th>Участник</th><th>Время</th><th>Статус</th></tr></thead><tbody id="governanceAudit"><tr><td colspan="5">Действий управления пока нет.</td></tr></tbody></table></div>
      <h3>Перевод history</h3><div class="table-wrap"><table><thead><tr><th>№</th><th>Откуда</th><th>Куда</th><th>Сумма</th><th>Кудаtal after</th></tr></thead><tbody id="transferLedger"><tr><td colspan="5">Переводов пока нет.</td></tr></tbody></table></div>
      <h3>Реестр сбора комиссий</h3><div class="table-wrap"><table><thead><tr><th>№</th><th>Сторона</th><th>Кошелёк</th><th>Открытая комиссия</th><th>Скрытая комиссия</th><th>Кудаtal credit</th><th>Ликвидность</th><th>Разработчики</th><th>Сжигание</th><th>Резерв</th><th>Баланс хранилища</th></tr></thead><tbody id="treasuryLedger"><tr><td colspan="11">Запустите симуляцию рынка.</td></tr></tbody></table></div>
      <h3>Состояние рынков</h3><div id="markets" class="market-list"></div>
      <h3>Сигналы обнаружения</h3><ul id="signals"><li>Запустите эксперимент.</li></ul>
      <h3>Кудаp and bottom bot PnL</h3><div class="table-wrap"><table><thead><tr><th>Бот</th><th>Стратегия</th><th>Капитал</th><th>PnL</th><th>PnL %</th></tr></thead><tbody id="portfolios"></tbody></table></div>
      <div class="divider"></div>
      <div class="section-head"><h2>Trap tournament</h2><span class="pill">ЗАЩИТНАЯ МОДЕЛЬ</span></div>
      <p class="hint">Четыре искусственных сценария атаки проверяют выбранные правила защиты. Все кошельки и действия вымышленные.</p>
      <div class="metrics">
        <div><small>Попытки</small><strong id="attempts">—</strong></div>
        <div><small>Заблокировано</small><strong id="blocked">—</strong></div>
        <div><small>Средняя доля заблокированных снайперов</small><strong id="sniperBlock">—</strong></div>
        <div><small>Ложные блокировки обычных пользователей</small><strong id="falsePositive">—</strong></div>
      </div>
      <h3>Сравнение сценариев</h3><div class="table-wrap"><table><thead><tr><th>Сценарий</th><th>Попытки</th><th>Заблокировано</th><th>Снайперы заблокированы</th><th>Ложные блокировки обычных пользователей</th></tr></thead><tbody id="scenarios"><tr><td colspan="5">Запустите турнир защитных стратегий.</td></tr></tbody></table></div>
      <h3>Причины блокировки</h3><ul id="reasons"><li>Результатов турнира пока нет.</li></ul>
      <h3>Последние виртуальные сделки</h3><div class="table-wrap"><table><thead><tr><th>Сторона</th><th>Кошелёк</th><th>Кудаken</th><th>Задержка</th><th>Вход</th><th>Выход</th><th>Открытая комиссия</th><th>Скрытая комиссия</th></tr></thead><tbody id="events"></tbody></table></div>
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
let tokenСжиганиеState = null;
let stakingState = null;
let stakingRewardsState = null;
let simulationClock = Date.now();
const bucketLabels = { liquidity: "Ликвидность", developers: "Разработчики", burn: "Сжигание", reserve: "Резерв", stakingRewards: "Награды стейкинга" };
function renderTreasuryManager() {
  if (!treasuryManager) return;
  for (const key of Object.keys(bucketLabels)) $(`bucket${key[0].toUpperCase()}${key.slice(1)}`).textContent = fmt(treasuryManager.balances[key]);
  $("treasuryBalance").textContent = fmt(treasuryManager.total);
  $("transferLedger").innerHTML = treasuryManager.ledger.slice().reverse().map(entry => `<tr><td>${entry.id}</td><td>${bucketLabels[entry.from]}</td><td>${(entry.to === "paid" ? "Выплачено" : bucketLabels[entry.to])}</td><td>${fmt(entry.amount)}</td><td>${fmt(entry.totalAfter)}</td></tr>`).join("") || '<tr><td colspan="5">Переводов пока нет.</td></tr>';
  renderGovernance();
}
function renderЛиквидностьAccessAudit() {
  if (!liquidityAccessState) return;
  $("liquidityAccessAudit").innerHTML = liquidityAccessState.auditLog.slice().reverse().map(entry =>
    '<tr><td>' + entry.action + '</td><td>' + entry.wallet + '</td><td class="' + (entry.allowed ? "positive" : "negative") + '">' + (entry.allowed ? "Разрешено" : "Заблокировано") + '</td><td>' + entry.reason + '</td></tr>'
  ).join("") || '<tr><td colspan="4">Проверок доступа пока нет.</td></tr>';
}
function renderКудаkenСжигание() {
  if (!tokenСжиганиеState) return;
  const tokenId = $("burnКудаken").value;
  $("burnSupply").textContent = fmt(tokenСжиганиеState.totalSupply[tokenId] ?? 0);
  $("burnedКудаtal").textContent = fmt(tokenСжиганиеState.burnedСумма[tokenId] ?? 0);
  $("burnAudit").innerHTML = tokenСжиганиеState.auditLog.slice().reverse().map(entry =>
    '<tr><td>' + entry.wallet + '</td><td>' + entry.tokenId + '</td><td>' + fmt(entry.amount) + '</td><td class="' + (entry.allowed ? "positive" : "negative") + '">' + (entry.allowed ? "Сжиганиеed" : "Заблокировано") + '</td><td>' + new Date(entry.at).toLocaleString() + '</td></tr>'
  ).join("") || '<tr><td colspan="5">Попыток сжигания пока нет.</td></tr>';
}
function renderGovernance() {
  if (!governanceState) return;
  const proposals = governanceState.proposals;
  $("proposalSelect").innerHTML = proposals.length ? proposals.map(p => '<option value="' + p.id + '">№' + p.id + ' · ' + bucketLabels[p.from] + ' → ' + bucketLabels[p.to] + ' · ' + p.status + '</option>').join("") : '<option value="">Нет предложений</option>';
  $("governanceAudit").innerHTML = governanceState.auditLog.slice().reverse().map(entry => '<tr><td>№' + entry.id + '</td><td>' + entry.action + '</td><td>' + entry.actor + '</td><td>' + new Date(entry.at).toLocaleString() + '</td><td>' + entry.status + '</td></tr>').join("") || '<tr><td colspan="5">Действий управления пока нет.</td></tr>';
    const required = governanceState.config.requiredПодтверждения;
  $("proposalLedger").innerHTML = proposals.slice().reverse().map(p => '<tr><td>' + p.id + '</td><td>' + bucketLabels[p.from] + ' → ' + bucketLabels[p.to] + '</td><td>' + fmt(p.amount) + '</td><td>' + p.proposer + '</td><td>' + p.approvals.length + '/' + required + '</td><td>' + p.status + '</td><td>' + (p.large && p.status === "pending" ? new Date(p.executeAfter).toLocaleString() : "Immediate") + '</td></tr>').join("") || '<tr><td colspan="7">Нет предложений.</td></tr>';
  const guardians = governanceState.config.approvers;
  $("approverSelect").innerHTML = guardians.map(id => '<option value="' + id + '">' + id.replace("guardian-", "Guardian ") + '</option>').join("");
  $("transferИнициатор").innerHTML = '<option value="treasurer">Казначей</option>' + guardians.map(id => '<option value="' + id + '">' + id.replace("guardian-", "Guardian ") + '</option>').join("");
  $("approveПредложение").disabled = required === 0;
  $("cancelПредложение").disabled = required === 0;
  $("governanceСтатус").textContent = "Режим: " + governanceState.config.mode + " · кворум: " + required + "/" + guardians.length + " · порог: " + governanceState.config.largeПереводPercent + "% · задержка: " + (governanceState.config.delayMs / 3600000) + "h.";
}
const allocationIds = { liquidity: "allocЛиквидность", developers: "allocРазработчики", burn: "allocСжигание", reserve: "allocРезерв" };
function readAllocation() { return Object.fromEntries(Object.entries(allocationIds).map(([key,id]) => [key, Number($(id).value)])); }
function updateAllocationКудаtal() { const total = Object.values(readAllocation()).reduce((sum,value) => sum + value, 0); $("allocationКудаtal").textContent = `${total.toFixed(1)}%`; $("allocationКудаtal").classList.toggle("invalid", Math.abs(total - 100) > 1e-9); }
Object.values(allocationIds).forEach(id => $(id).addEventListener("input", updateAllocationКудаtal));
updateAllocationКудаtal();
$("tokens").addEventListener("input", () => $("tokenOut").textContent = $("tokens").value);
$("bots").addEventListener("input", () => $("botOut").textContent = $("bots").value);
$("guard").addEventListener("input", () => $("guardOut").textContent = $("guard").value);
$("cooldown").addEventListener("input", () => $("cooldownOut").textContent = $("cooldown").value);

$("run").addEventListener("click", () => {
  try {
    const result = runSimulation({
      tokenCount: Number($("tokens").value), botCount: Number($("bots").value),
      initialЛиквидность: Number($("liquidity").value), feeBps: Number($("fee").value), hiddenFeeBps: Number($("hiddenFee").value),
      treasuryAllocation: readAllocation(), seed: Number($("seed").value)
    });
    governanceState = createTreasuryGovernance(result.treasury.buckets, { mode: $("governanceMode").value, largeПереводPercent: Number($("largeПереводPercent").value), delayMs: Number($("timelockHours").value) * 60 * 60 * 1000 });
    liquidityAccessState = createЛиквидностьAccess({
      mode: $("liquidityAccessMode").value,
      teamКошелёкs: $("teamКошелёкs").value.split(/\r?\n/).map(wallet => wallet.trim()).filter(Boolean)
    });
    $("liquidityAccessСтатус").textContent = "Правило инициализировано: " + liquidityAccessState.config.mode + " · " + liquidityAccessState.config.teamКошелёкs.length + " кошельков команды.";
    renderЛиквидностьAccessAudit();
    const simulatedBalances = Object.fromEntries(result.bots.map(bot => [bot.id, bot.holdings]));
    tokenСжиганиеState = createКудаkenСжиганиеPolicy({
      mode: $("burnAccessMode").value,
      teamКошелёкs: $("teamКошелёкs").value.split(/\r?\n/).map(wallet => wallet.trim()).filter(Boolean),
      balances: simulatedBalances
    });
    const tokenIds = [...new Set(Object.values(simulatedBalances).flatMap(tokens => Object.keys(tokens)))].sort();
    $("burnКудаken").innerHTML = tokenIds.map(tokenId => '<option value="' + tokenId + '">' + tokenId + '</option>').join("") || '<option value="">No held tokens</option>';
    renderКудаkenСжигание();
    $("burnСтатус").textContent = "Сжигание policy initialized: " + tokenСжиганиеState.config.mode + ". Общий белый список команды содержит " + tokenСжиганиеState.config.teamКошелёкs.length + " wallet(s).";
    const stakingBalances = Object.fromEntries(result.bots.map(bot => [bot.id, bot.holdings]));
    stakingState = createStakingAccess({
      mode: $("stakingAccessMode").value,
      teamКошелёкs: $("teamКошелёкs").value.split(/\r?\n/).map(wallet => wallet.trim()).filter(Boolean),
      balances: stakingBalances,
      lockPeriodMs: 0
    });
    const stakingКудаkenIds = [...new Set(Object.values(stakingBalances).flatMap(tokens => Object.keys(tokens)))].sort();
    $("stakingКудаken").innerHTML = stakingКудаkenIds.map(tokenId => '<option value="' + tokenId + '">' + tokenId + '</option>').join("") || '<option value="">No held tokens</option>';
    stakingRewardsState = createStakingRewards({
      aprBps: 500,
      lockPeriodMs: 0,
      reserveByКудаken: Object.fromEntries(stakingКудаkenIds.map(tokenId => [tokenId, 0]))
    });
    $("stakingFundingКудаken").innerHTML = stakingКудаkenIds.map(tokenId => '<option value="' + tokenId + '">' + tokenId + '</option>').join("") || '<option value="">No tokens</option>';
    $("stakingPeriodСтатус").textContent = "Staking initialized: " + stakingState.config.mode + " · period closed · " + stakingState.config.teamКошелёкs.length + " кошельков команды.";
    renderStaking();
    treasuryManager = governanceState.treasury;
    simulationClock = Date.now();
    $("transferСтатус").textContent = "Treasury initialized. Переводs are virtual and recorded in the ledger.";
    $("transferСумма").value = "";
    renderTreasuryManager();
    $("executed").textContent = result.executed.toLocaleString();
    $("pnl").textContent = fmt(result.summary.totalPnl);
    $("winners").textContent = `${result.summary.profitableБотs} / ${result.botCount}`;
    $("score").textContent = result.detection.score + "/100";
    $("buys").textContent = result.summary.buyCount;
    $("sells").textContent = result.summary.sellCount;
    $("fees").textContent = fmt(result.summary.feesQuoteEquivalent);
    $("visibleFees").textContent = fmt(result.summary.visibleFeesQuoteEquivalent);
    $("hiddenFees").textContent = fmt(result.summary.hiddenFeesQuoteEquivalent);
    $("treasuryBalance").textContent = fmt(result.treasury.balance);
    $("treasuryVisible").textContent = fmt(result.treasury.visibleFees);
    $("treasuryHidden").textContent = fmt(result.treasury.hiddenFees);
    $("treasuryНе распределено").textContent = fmt(result.treasury.unallocated);
    $("bucketЛиквидность").textContent = fmt(result.treasury.buckets.liquidity);
    $("bucketРазработчики").textContent = fmt(result.treasury.buckets.developers);
    $("bucketСжигание").textContent = fmt(result.treasury.buckets.burn);
    $("bucketРезерв").textContent = fmt(result.treasury.buckets.reserve);
    $("treasuryLedger").innerHTML = result.treasury.ledger.slice(-30).reverse().map(e => `<tr><td>${e.id}</td><td>${e.side.toUpperCase()}</td><td>${e.walletId}</td><td>${fmt(e.visibleFee)}</td><td>${fmt(e.hiddenFee)}</td><td>${fmt(e.totalFee)}</td><td>${fmt(e.allocation.liquidity)}</td><td>${fmt(e.allocation.developers)}</td><td>${fmt(e.allocation.burn)}</td><td>${fmt(e.allocation.reserve)}</td><td>${fmt(e.balanceAfter)}</td></tr>`).join("") || "<tr><td colspan=\"11\">Комиссии ещё не собраны.</td></tr>";
    $("markets").innerHTML = result.markets.map(m => `<div class="market"><b>${m.tokenId}</b><span>Start: ${m.initialPrice.toFixed(6)}</span><span>Final: ${m.spotPrice.toFixed(6)}</span><span>Quote reserve: ${fmt(m.quoteРезерв)}</span></div>`).join("");
    $("signals").innerHTML = result.detection.signals.length ? result.detection.signals.map(s => `<li>${s}</li>`).join("") : "<li>No high-intensity signals detected.</li>";
    const ranked = [...result.bots].sort((a,b) => b.pnl - a.pnl);
    const selected = [...ranked.slice(0, 8), ...ranked.slice(-5).reverse()];
    $("portfolios").innerHTML = selected.map(b => `<tr><td>${b.id}</td><td>${b.type}</td><td>${fmt(b.equity)}</td><td class="${b.pnl >= 0 ? "positive" : "negative"}">${fmt(b.pnl)}</td><td>${b.pnlPct.toFixed(2)}%</td></tr>`).join("");
    $("events").innerHTML = result.events.slice(-30).reverse().map(e => `<tr><td>${e.side.toUpperCase()}</td><td>${e.walletId}</td><td>${e.tokenId}</td><td>${e.delayMs} ms</td><td>${fmt(e.amountIn)}</td><td>${fmt(e.amountOut)}</td><td>${fmt(e.fee)}</td><td>${fmt(e.hiddenFee)} (${fmt(e.hiddenFeeQuoteEquivalent)} quote)</td></tr>`).join("");
  } catch (error) { alert(error.message); }
});


$("transferFunds").addEventListener("click", () => {
  try {
    if (!treasuryManager) throw new Error("Сначала запустите симуляцию рынка.");
    if (!governanceState) throw new Error("Сначала запустите симуляцию рынка.");
    governanceState = submitGovernedПеревод(governanceState, {
      from: $("transferОткуда").value,
      to: $("transferКуда").value,
      tokenId: $("transferКуда").value === "stakingRewards" ? $("stakingFundingКудаken").value : undefined,
      amount: Number($("transferСумма").value),
      proposer: $("transferИнициатор").value,
      now: simulationClock
    });
    treasuryManager = governanceState.treasury;
    if ($("transferКуда").value === "stakingRewards" && $("stakingFundingКудаken").value) {
      stakingRewardsState.reserveByКудаken[$("stakingFundingКудаken").value] = governanceState.stakingRewardРезервs[$("stakingFundingКудаken").value] ?? 0;
      renderStaking();
    }
    renderTreasuryManager();
    const latest = governanceState.proposals[governanceState.proposals.length - 1];
    $("transferСтатус").textContent = latest.status === "pending" ? "Large transfer queued as proposal №" + latest.id + "; ожидает подтверждений и окончания блокировки." : latest.to === "stakingRewards" ? "Резерв наград funded for " + latest.tokenId + ". Treasury value moved from Резерв to Награды стейкинга." : "Перевод executed immediately. Treasury total is unchanged.";
    $("transferСумма").value = "";
  } catch (error) {
    $("transferСтатус").textContent = error.message;
  }
});

$("checkЛиквидностьAccess").addEventListener("click", () => {
  try {
    if (!liquidityAccessState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = authorizeЛиквидностьДействие(liquidityAccessState, {
      action: $("accessTestДействие").value,
      wallet: $("accessTestКошелёк").value,
      now: simulationClock
    });
    liquidityAccessState = result.state;
    $("liquidityAccessСтатус").textContent = (result.allowed ? "РАЗРЕШЕНО — " : "ЗАБЛОКИРОВАНО — ") + result.reason;
    renderЛиквидностьAccessAudit();
  } catch (error) {
    $("liquidityAccessСтатус").textContent = error.message;
  }
});

function renderStaking() {
  if (!stakingState) return;
  const tokenId = $("stakingКудаken").value;
  const wallet = $("stakingКошелёк").value.trim();
  $("stakingКудаtal").textContent = fmt(stakingState.totalStaked[tokenId] ?? 0);
  $("stakingКошелёкКудаtal").textContent = fmt(stakingState.staked[wallet]?.[tokenId] ?? 0);
  const rewardPreview = stakingRewardsState ? previewStakingReward(stakingState, stakingRewardsState, { wallet, tokenId, now: simulationClock }) : { accrued: 0, reserve: 0 };
  $("stakingRewardPreview").textContent = fmt(rewardPreview.accrued);
  $("stakingРезерв").textContent = fmt(governanceState?.stakingRewardРезервs[tokenId] ?? 0);
  $("stakingPaid").textContent = fmt(stakingRewardsState?.paidByКудаken[tokenId] ?? 0);
  $("stakingVip").textContent = getStakingVipСтатус(stakingState, wallet).level;
  $("stakingPenalties").textContent = fmt(stakingState.penaltiesByКудаken?.[tokenId] ?? 0);
  $("stakingPeriodСтатус").textContent = "Режим: " + stakingState.config.mode + " · период: " + stakingState.period.status + " · команда управляет периодом; пока он открыт, стейкать могут все.";
  $("openStakingPeriod").disabled = !stakingState || stakingState.config.mode === "off" || stakingState.period.status === "open";
  $("closeStakingPeriod").disabled = !stakingState || stakingState.period.status === "closed";
  $("stakingAudit").innerHTML = stakingState.auditLog.slice().reverse().map(entry =>
    '<tr><td>' + entry.action + '</td><td>' + entry.wallet + '</td><td>' + (entry.tokenId || "—") + '</td><td>' + (entry.amount === undefined ? "—" : fmt(entry.amount)) + '</td><td>' + (entry.penalty === undefined ? "—" : fmt(entry.penalty)) + '</td><td>' + (entry.returned === undefined ? "—" : fmt(entry.returned)) + '</td><td class="' + (entry.allowed ? "positive" : "negative") + '">' + (entry.allowed ? "Разрешено" : "Заблокировано") + '</td><td>' + entry.reason + '</td></tr>'
  ).join("") || '<tr><td colspan="8">Действий стейкинга пока нет.</td></tr>';
}
function updateStaking(action) {
  try {
    if (!stakingState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = setStakingPeriod(stakingState, { action, wallet: $("stakingManagerКошелёк").value, now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodСтатус").textContent = (result.allowed ? "УСПЕШНО — " : "ЗАБЛОКИРОВАНО — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodСтатус").textContent = error.message; }
}
$("openStakingPeriod").addEventListener("click", () => updateStaking("open"));
$("closeStakingPeriod").addEventListener("click", () => updateStaking("close"));
$("stakingКошелёк").addEventListener("input", renderStaking);
$("stakingКудаken").addEventListener("change", renderStaking);
$("submitStake").addEventListener("click", () => {
  try {
    if (!stakingState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = submitStake(stakingState, { wallet: $("stakingКошелёк").value, tokenId: $("stakingКудаken").value, amount: Number($("stakingСумма").value), tierId: $("stakingУровень").value, now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodСтатус").textContent = (result.allowed ? "СТЕЙК ПРИНЯТ — " : "STAKE ЗАБЛОКИРОВАНО — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodСтатус").textContent = error.message; }
});
$("claimStakingRewards").addEventListener("click", () => {
  try {
    if (!stakingState || !stakingRewardsState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = claimStakingRewards(stakingState, stakingRewardsState, { wallet: $("stakingКошелёк").value, tokenId: $("stakingКудаken").value, now: simulationClock });
    if (result.allowed) {
      governanceState = recordStakingRewardPayout(governanceState, { tokenId: $("stakingКудаken").value, amount: result.entry.amount, now: simulationClock });
      treasuryManager = governanceState.treasury;
      renderTreasuryManager();
    }
    stakingState = result.stakingState;
    stakingRewardsState = result.rewardsState;
    $("stakingPeriodСтатус").textContent = (result.allowed ? "НАГРАДЫ ПОЛУЧЕНЫ — " : "CLAIM ЗАБЛОКИРОВАНО — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodСтатус").textContent = error.message; }
});
$("withdrawStake").addEventListener("click", () => {
  try {
    if (!stakingState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = withdrawStake(stakingState, { wallet: $("stakingКошелёк").value, tokenId: $("stakingКудаken").value, amount: Number($("stakingСумма").value), now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodСтатус").textContent = (result.allowed ? "ВЫВОД ПРИНЯТ — " : "WITHDRAWAL ЗАБЛОКИРОВАНО — ") + result.reason;
    renderStaking();
  } catch (error) { $("stakingPeriodСтатус").textContent = error.message; }
});
$("earlyExitStake").addEventListener("click", () => {
  try {
    if (!stakingState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = earlyExitStake(stakingState, { wallet: $("stakingКошелёк").value, tokenId: $("stakingКудаken").value, amount: Number($("stakingСумма").value), now: simulationClock });
    stakingState = result.state;
    $("stakingPeriodСтатус").textContent = (result.allowed ? "ДОСРОЧНЫЙ ВЫХОД — " : "EARLY EXIT ЗАБЛОКИРОВАНО — ") + result.reason + (result.allowed ? " · штраф: " + fmt(result.entry.penalty) + " · возвращено: " + fmt(result.entry.returned) : "");
    renderStaking();
  } catch (error) { $("stakingPeriodСтатус").textContent = error.message; }
});
$("burnКудаken").addEventListener("change", renderКудаkenСжигание);
$("submitСжигание").addEventListener("click", () => {
  try {
    if (!tokenСжиганиеState) throw new Error("Сначала запустите симуляцию рынка.");
    const result = submitКудаkenСжигание(tokenСжиганиеState, {
      wallet: $("burnКошелёк").value,
      tokenId: $("burnКудаken").value,
      amount: Number($("burnСумма").value),
      now: simulationClock
    });
    tokenСжиганиеState = result.state;
    $("burnСтатус").textContent = (result.allowed ? "СЖИГАНИЕ ПРИНЯТО — " : "BURN ЗАБЛОКИРОВАНО — ") + result.reason;
    renderКудаkenСжигание();
  } catch (error) {
    $("burnСтатус").textContent = error.message;
  }
});
function selectedПредложениеId() { const value = Number($("proposalSelect").value); return Number.isInteger(value) && value > 0 ? value : null; }
$("approveПредложение").addEventListener("click", () => {
  try { const proposalId = selectedПредложениеId(); if (!governanceState || !proposalId) throw new Error("Сначала выберите предложение.");
    governanceState = approveTreasuryПредложение(governanceState, { proposalId, approver: $("approverSelect").value, now: simulationClock });
    renderTreasuryManager(); $("governanceСтатус").textContent = "Подтверждение записано в журнал аудита."; }
  catch (error) { $("governanceСтатус").textContent = error.message; }
});
$("executeПредложение").addEventListener("click", () => {
  try { const proposalId = selectedПредложениеId(); if (!governanceState || !proposalId) throw new Error("Сначала выберите предложение.");
    governanceState = executeTreasuryПредложение(governanceState, { proposalId, now: simulationClock }); treasuryManager = governanceState.treasury;
    const executedПредложение = governanceState.proposals.find(proposal => proposal.id === proposalId);
    if (executedПредложение?.to === "stakingRewards") {
      stakingRewardsState.reserveByКудаken[executedПредложение.tokenId] = governanceState.stakingRewardРезервs[executedПредложение.tokenId] ?? 0;
      renderStaking();
    }
    renderTreasuryManager(); $("governanceСтатус").textContent = "Предложение executed. Баланс казначействаs updated."; }
  catch (error) { $("governanceСтатус").textContent = error.message; }
});
$("cancelПредложение").addEventListener("click", () => {
  try { const proposalId = selectedПредложениеId(); if (!governanceState || !proposalId) throw new Error("Сначала выберите предложение.");
    governanceState = cancelTreasuryПредложение(governanceState, { proposalId, actor: $("approverSelect").value, now: simulationClock });
    renderTreasuryManager(); $("governanceСтатус").textContent = "Предложение cancelled. Резервd funds released."; }
  catch (error) { $("governanceСтатус").textContent = error.message; }
});
$("advanceClock").addEventListener("click", () => { const hours = governanceState ? governanceState.config.delayMs / 3600000 : 72; simulationClock += (governanceState ? governanceState.config.delayMs : 72 * 60 * 60 * 1000); $("governanceСтатус").textContent = "Время симуляции перемотано на " + hours + " hours. Только песочница; реального ожидания не было."; });
$("tournament").addEventListener("click", () => {
  try {
    const result = runTrapКудаurnament({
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
