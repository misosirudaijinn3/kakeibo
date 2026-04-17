/* =========================================================
   かけいぼ — 一人暮らし向け家計簿アプリ
   ========================================================= */

const STORAGE_KEY = 'kakeibo_v1';

const DEFAULT_CATEGORIES = {
  expense: [
    { id: 'food',     name: '食費',   icon: '🍚', color: '#ffb347' },
    { id: 'grocery',  name: '日用品', icon: '🧼', color: '#ffc857' },
    { id: 'dining',   name: '外食',   icon: '🍜', color: '#ff8c42' },
    { id: 'rent',     name: '家賃',   icon: '🏠', color: '#c4e17f' },
    { id: 'utility',  name: '光熱費', icon: '💡', color: '#9ed36a' },
    { id: 'comm',     name: '通信費', icon: '📱', color: '#7ac29a' },
    { id: 'trans',    name: '交通',   icon: '🚃', color: '#a8dadc' },
    { id: 'fun',      name: '娯楽',   icon: '🎮', color: '#f4a7c0' },
    { id: 'health',   name: '健康',   icon: '💊', color: '#ffcad4' },
    { id: 'other_e',  name: 'その他', icon: '🌼', color: '#d3d3d3' },
  ],
  income: [
    { id: 'salary',   name: '給料',     icon: '💼', color: '#9ed36a' },
    { id: 'bonus',    name: 'ボーナス', icon: '🎁', color: '#c4e17f' },
    { id: 'side',     name: '副業',     icon: '💻', color: '#7ac29a' },
    { id: 'other_i',  name: 'その他',   icon: '✨', color: '#ffcc70' },
  ],
};

/* ---------- State ---------- */
let state = {
  entries: [],
  categories: DEFAULT_CATEGORIES,
  goals: { expense: 0, savings: 0, byCategory: {} },
  theme: 'sunny',
};

/* ---------- Persistence ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { ...state, ...parsed };
      if (!state.categories.expense) state.categories = DEFAULT_CATEGORIES;
      if (!state.goals) state.goals = { expense: 0, savings: 0, byCategory: {} };
      if (!state.goals.byCategory) state.goals.byCategory = {};
    }
  } catch (e) {
    console.warn('load failed', e);
  }
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- Helpers ---------- */
const yen = n => '¥' + Math.round(n).toLocaleString('ja-JP');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const parseDate = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const fmtDate = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

function getCategory(id, type) {
  const list = state.categories[type] || [];
  return list.find(c => c.id === id) || { id, name: '不明', icon: '❓', color: '#ccc' };
}

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

/* ---------- Quick Entry ---------- */
let amount = 0;
let currentType = 'expense';
let selectedCategoryId = null;

function updateAmountDisplay() {
  const el = document.getElementById('amount-display');
  el.textContent = amount.toLocaleString('ja-JP');
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

function buzz(ms) {
  if (navigator.vibrate) { try { navigator.vibrate(ms); } catch(e) {} }
}

function setupKeypad() {
  document.querySelectorAll('.keypad .key').forEach(btn => {
    btn.addEventListener('click', () => {
      const v = btn.textContent.trim();
      if (v === '⌫') {
        amount = Math.floor(amount / 10);
        buzz(8);
      } else if (v === '00') {
        if (amount === 0) return;
        amount = Math.min(amount * 100, 99999999);
        buzz(5);
      } else {
        amount = Math.min(amount * 10 + Number(v), 99999999);
        buzz(5);
      }
      updateAmountDisplay();
    });
  });
}

function setupTypeToggle() {
  document.querySelectorAll('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentType = btn.dataset.type;
      selectedCategoryId = null;
      renderCategoryPicker();
    });
  });
}

function renderCategoryPicker() {
  const wrap = document.getElementById('category-picker');
  wrap.innerHTML = '';
  const cats = state.categories[currentType] || [];
  if (!selectedCategoryId && cats.length) selectedCategoryId = cats[0].id;

  cats.forEach(c => {
    const chip = document.createElement('button');
    chip.className = 'cat-chip' + (c.id === selectedCategoryId ? ' active' : '');
    chip.innerHTML = `<span class="cat-ico">${c.icon}</span>${c.name}`;
    chip.style.borderColor = c.id === selectedCategoryId ? c.color : 'transparent';
    chip.addEventListener('click', () => {
      selectedCategoryId = c.id;
      renderCategoryPicker();
    });
    wrap.appendChild(chip);
  });
}

function saveEntry() {
  if (amount <= 0) { toast('金額を入力してね 🍊'); shake('.amount-display'); return; }
  if (!selectedCategoryId) { toast('カテゴリを選んでね 🌱'); return; }
  const date = document.getElementById('entry-date').value || todayStr();
  const memo = document.getElementById('entry-memo').value.trim();

  const entry = {
    id: uid(),
    type: currentType,
    amount: amount,
    categoryId: selectedCategoryId,
    date: date,
    memo: memo,
    createdAt: Date.now(),
  };
  state.entries.push(entry);
  saveState();

  celebrate(currentType);
  buzz([10, 40, 10]);
  toast(currentType === 'expense' ? `支出を記録 💸 ${yen(amount)}` : `収入を記録 💰 ${yen(amount)}`);

  amount = 0;
  updateAmountDisplay();
  document.getElementById('entry-memo').value = '';

  renderAll();
}

/* ---------- Toast ---------- */
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- Shake ---------- */
function shake(selector) {
  const el = document.querySelector(selector);
  if (!el) return;
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }],
    { duration: 400, easing: 'ease-out' }
  );
}

/* ---------- Particles celebrate ---------- */
function celebrate(type) {
  const container = document.getElementById('particles-container');
  const emojis = type === 'expense'
    ? ['🍊','💸','🌟','🧡','✨']
    : ['💰','🌱','🌟','💚','✨'];
  const saveBtn = document.getElementById('save-btn').getBoundingClientRect();
  const originX = saveBtn.left + saveBtn.width/2;
  const originY = saveBtn.top + saveBtn.height/2;

  for (let i = 0; i < 14; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.textContent = emojis[Math.floor(Math.random()*emojis.length)];
    p.style.left = originX + 'px';
    p.style.top = originY + 'px';
    const angle = Math.random() * Math.PI * 2;
    const dist = 80 + Math.random()*180;
    p.style.setProperty('--dx', Math.cos(angle)*dist + 'px');
    p.style.setProperty('--dy', Math.sin(angle)*dist - 80 + 'px');
    p.style.setProperty('--rot', (Math.random()*720 - 360) + 'deg');
    container.appendChild(p);
    setTimeout(() => p.remove(), 1500);
  }
}

/* ---------- Animated number ---------- */
function animateNumber(el, target, formatter = yen) {
  const start = Number(el.dataset.value || 0);
  const duration = 600;
  const startTime = performance.now();
  function step(now) {
    const t = Math.min(1, (now - startTime)/duration);
    const eased = 1 - Math.pow(1-t, 3);
    const val = start + (target - start) * eased;
    el.textContent = formatter(val);
    if (t < 1) requestAnimationFrame(step);
    else el.dataset.value = target;
  }
  requestAnimationFrame(step);
}

/* ---------- Dashboard ---------- */
function getMonthEntries(year, month) {
  return state.entries.filter(e => {
    const d = parseDate(e.date);
    return d.getFullYear() === year && d.getMonth() === month;
  });
}

function renderDashboard() {
  const now = new Date();
  const monthEntries = getMonthEntries(now.getFullYear(), now.getMonth());

  const income = monthEntries.filter(e => e.type === 'income').reduce((s,e) => s+e.amount, 0);
  const expense = monthEntries.filter(e => e.type === 'expense').reduce((s,e) => s+e.amount, 0);
  const balance = income - expense;

  const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  const elapsed = Math.min(now.getDate(), daysInMonth);
  const avg = elapsed > 0 ? expense / elapsed : 0;

  animateNumber(document.getElementById('sum-income'), income);
  animateNumber(document.getElementById('sum-expense'), expense);
  const balEl = document.getElementById('sum-balance');
  animateNumber(balEl, balance);
  balEl.classList.toggle('positive', balance >= 0);
  balEl.classList.toggle('negative', balance < 0);
  animateNumber(document.getElementById('sum-avg'), avg);

  renderCategoryChart(monthEntries);
  renderDailyChart(monthEntries, now);
}

/* ---------- Charts ---------- */
let categoryChart, dailyChart, monthlyChart, yearlyCatChart;

function renderCategoryChart(entries) {
  const ctx = document.getElementById('chart-category').getContext('2d');
  const expenses = entries.filter(e => e.type === 'expense');
  const byCat = {};
  expenses.forEach(e => { byCat[e.categoryId] = (byCat[e.categoryId] || 0) + e.amount; });
  const labels = [], data = [], colors = [];
  Object.entries(byCat).sort((a,b) => b[1]-a[1]).forEach(([id, v]) => {
    const c = getCategory(id, 'expense');
    labels.push(`${c.icon} ${c.name}`);
    data.push(v);
    colors.push(c.color);
  });

  if (categoryChart) categoryChart.destroy();
  if (!data.length) { ctx.clearRect(0,0,ctx.canvas.width, ctx.canvas.height); return; }

  categoryChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderColor: '#fff', borderWidth: 3 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { animateScale: true, animateRotate: true, duration: 900, easing: 'easeOutCubic' },
      plugins: {
        legend: { position: 'right', labels: { font: { family: "'M PLUS Rounded 1c'", size: 12 } } },
        tooltip: { callbacks: { label: c => `${c.label}: ${yen(c.parsed)}` } },
      },
      cutout: '62%',
    }
  });
}

function renderDailyChart(entries, refDate) {
  const ctx = document.getElementById('chart-daily').getContext('2d');
  const days = new Date(refDate.getFullYear(), refDate.getMonth()+1, 0).getDate();
  const expenseArr = new Array(days).fill(0);
  const incomeArr = new Array(days).fill(0);
  entries.forEach(e => {
    const d = parseDate(e.date).getDate();
    if (e.type === 'expense') expenseArr[d-1] += e.amount;
    else incomeArr[d-1] += e.amount;
  });
  const labels = expenseArr.map((_,i) => i+1 + '日');

  if (dailyChart) dailyChart.destroy();
  dailyChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: '支出', data: expenseArr, backgroundColor: '#ff8c42', borderRadius: 6 },
        { label: '収入', data: incomeArr, backgroundColor: '#9ed36a', borderRadius: 6 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 700, easing: 'easeOutCubic' },
      plugins: { legend: { labels: { font: { family: "'M PLUS Rounded 1c'" } } } },
      scales: {
        x: { ticks: { font: { family: "'M PLUS Rounded 1c'", size: 10 } } },
        y: { ticks: { callback: v => yen(v), font: { family: "'M PLUS Rounded 1c'" } } },
      }
    }
  });
}

function renderAnalytics() {
  const now = new Date();
  const months = 12;
  const labels = [], exp = [], inc = [];
  for (let i = months-1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
    labels.push(`${d.getFullYear()}/${d.getMonth()+1}`);
    const list = getMonthEntries(d.getFullYear(), d.getMonth());
    exp.push(list.filter(e => e.type==='expense').reduce((s,e)=>s+e.amount,0));
    inc.push(list.filter(e => e.type==='income').reduce((s,e)=>s+e.amount,0));
  }
  const ctx = document.getElementById('chart-monthly').getContext('2d');
  if (monthlyChart) monthlyChart.destroy();
  monthlyChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: '支出', data: exp, borderColor: '#ff8c42', backgroundColor: 'rgba(255,140,66,.18)', tension: .35, fill: true, pointRadius: 5, pointBackgroundColor: '#ff8c42' },
        { label: '収入', data: inc, borderColor: '#9ed36a', backgroundColor: 'rgba(158,211,106,.18)', tension: .35, fill: true, pointRadius: 5, pointBackgroundColor: '#9ed36a' },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 900, easing: 'easeOutCubic' },
      plugins: { legend: { labels: { font: { family: "'M PLUS Rounded 1c'" } } } },
      scales: {
        x: { ticks: { font: { family: "'M PLUS Rounded 1c'" } } },
        y: { ticks: { callback: v => yen(v), font: { family: "'M PLUS Rounded 1c'" } } },
      }
    }
  });

  // yearly category
  const year = now.getFullYear();
  const yearEntries = state.entries.filter(e => parseDate(e.date).getFullYear() === year && e.type === 'expense');
  const byCat = {};
  yearEntries.forEach(e => { byCat[e.categoryId] = (byCat[e.categoryId]||0) + e.amount; });
  const yLabels = [], yData = [], yColors = [];
  Object.entries(byCat).sort((a,b)=>b[1]-a[1]).forEach(([id,v]) => {
    const c = getCategory(id,'expense');
    yLabels.push(`${c.icon} ${c.name}`);
    yData.push(v); yColors.push(c.color);
  });
  const ctx2 = document.getElementById('chart-yearly-cat').getContext('2d');
  if (yearlyCatChart) yearlyCatChart.destroy();
  if (yData.length) {
    yearlyCatChart = new Chart(ctx2, {
      type: 'bar',
      data: { labels: yLabels, datasets: [{ label: '年間支出', data: yData, backgroundColor: yColors, borderRadius: 8 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        indexAxis: 'y',
        animation: { duration: 800, easing: 'easeOutCubic' },
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { callback: v => yen(v), font: { family: "'M PLUS Rounded 1c'" } } },
          y: { ticks: { font: { family: "'M PLUS Rounded 1c'" } } },
        }
      }
    });
  }

  // Stats boxes
  const nonZeroMonths = exp.filter(v => v > 0).length || 1;
  const avgMonth = exp.reduce((s,v)=>s+v,0) / nonZeroMonths;
  const incMonths = inc.filter(v => v > 0).length || 1;
  const avgInc = inc.reduce((s,v)=>s+v,0) / incMonths;

  // max expense day
  const byDay = {};
  state.entries.filter(e => e.type === 'expense').forEach(e => {
    byDay[e.date] = (byDay[e.date] || 0) + e.amount;
  });
  let maxDay = '-', maxVal = 0;
  Object.entries(byDay).forEach(([d,v]) => { if (v > maxVal) { maxVal = v; maxDay = d; } });

  const uniqueDays = new Set(state.entries.map(e => e.date)).size;

  animateNumber(document.getElementById('stat-avg-month'), avgMonth);
  animateNumber(document.getElementById('stat-avg-income'), avgInc);
  document.getElementById('stat-max-day').textContent = maxDay === '-' ? '-' : `${maxDay}\n${yen(maxVal)}`;
  document.getElementById('stat-days').textContent = uniqueDays + '日';
}

/* ---------- History ---------- */
let histPeriod = 'month';
let histCursor = new Date();

function renderHistory() {
  document.querySelectorAll('.period-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.period === histPeriod);
  });

  let start, end, label;
  const c = histCursor;
  if (histPeriod === 'day') {
    start = new Date(c.getFullYear(), c.getMonth(), c.getDate());
    end = new Date(c.getFullYear(), c.getMonth(), c.getDate()+1);
    label = `${c.getFullYear()}/${c.getMonth()+1}/${c.getDate()}`;
  } else if (histPeriod === 'month') {
    start = new Date(c.getFullYear(), c.getMonth(), 1);
    end = new Date(c.getFullYear(), c.getMonth()+1, 1);
    label = `${c.getFullYear()}年${c.getMonth()+1}月`;
  } else if (histPeriod === 'year') {
    start = new Date(c.getFullYear(), 0, 1);
    end = new Date(c.getFullYear()+1, 0, 1);
    label = `${c.getFullYear()}年`;
  } else {
    start = new Date(2000,0,1); end = new Date(2999,0,1); label = '全期間';
  }
  document.getElementById('period-label').textContent = label;

  const filtered = state.entries
    .filter(e => { const d = parseDate(e.date); return d >= start && d < end; })
    .sort((a,b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  // summary
  const inc = filtered.filter(e => e.type==='income').reduce((s,e)=>s+e.amount,0);
  const exp = filtered.filter(e => e.type==='expense').reduce((s,e)=>s+e.amount,0);
  const days = new Set(filtered.map(e=>e.date)).size || 1;
  const summary = document.getElementById('history-summary');
  summary.innerHTML = `
    <div class="mini-stat"><div class="mini-stat-label">収入合計</div><div class="mini-stat-value" style="color:var(--green-2)">${yen(inc)}</div></div>
    <div class="mini-stat"><div class="mini-stat-label">支出合計</div><div class="mini-stat-value" style="color:var(--orange-2)">${yen(exp)}</div></div>
    <div class="mini-stat"><div class="mini-stat-label">収支</div><div class="mini-stat-value" style="color:${inc-exp>=0?'var(--green-2)':'var(--danger)'}">${yen(inc-exp)}</div></div>
    <div class="mini-stat"><div class="mini-stat-label">1日平均支出</div><div class="mini-stat-value">${yen(exp/days)}</div></div>
  `;

  // list grouped by date
  const list = document.getElementById('history-list');
  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state"><span class="ico">🌱</span>記録がありません。ホームから入力してみよう！</div>`;
    return;
  }

  const groups = {};
  filtered.forEach(e => { (groups[e.date] = groups[e.date] || []).push(e); });
  const html = Object.entries(groups).map(([date, items]) => {
    const dayExp = items.filter(i=>i.type==='expense').reduce((s,i)=>s+i.amount,0);
    const dayInc = items.filter(i=>i.type==='income').reduce((s,i)=>s+i.amount,0);
    const d = parseDate(date);
    const wd = ['日','月','火','水','木','金','土'][d.getDay()];
    return `
      <div class="history-day">
        <div class="history-day-header">
          <div class="history-day-date">${date.slice(5).replace('-','/')} (${wd})</div>
          <div class="history-day-total">支出 ${yen(dayExp)} / 収入 ${yen(dayInc)}</div>
        </div>
        ${items.map(it => {
          const cat = getCategory(it.categoryId, it.type);
          return `
            <div class="history-entry">
              <div class="he-icon" style="background:${cat.color}33;color:${cat.color}">${cat.icon}</div>
              <div class="he-meta">
                <div class="he-cat">${cat.name}</div>
                <div class="he-memo">${it.memo ? it.memo : '—'}</div>
              </div>
              <div class="he-amount ${it.type}">${it.type==='expense'?'-':'+'}${yen(it.amount)}</div>
              <button class="he-del" data-id="${it.id}" title="削除">🗑</button>
            </div>`;
        }).join('')}
      </div>`;
  }).join('');
  list.innerHTML = html;

  list.querySelectorAll('.he-del').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (!confirm('この記録を削除しますか？')) return;
      state.entries = state.entries.filter(e => e.id !== id);
      saveState();
      renderAll();
      toast('削除しました 🗑');
    });
  });
}

function shiftHistory(dir) {
  const c = histCursor;
  if (histPeriod === 'day') c.setDate(c.getDate() + dir);
  else if (histPeriod === 'month') c.setMonth(c.getMonth() + dir);
  else if (histPeriod === 'year') c.setFullYear(c.getFullYear() + dir);
  renderHistory();
}

/* ---------- Goals ---------- */
function renderGoals() {
  document.getElementById('goal-expense').value = state.goals.expense || '';
  document.getElementById('goal-savings').value = state.goals.savings || '';

  const now = new Date();
  const monthEntries = getMonthEntries(now.getFullYear(), now.getMonth());
  const exp = monthEntries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
  const inc = monthEntries.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
  const savings = inc - exp;

  const expGoal = state.goals.expense || 0;
  const savGoal = state.goals.savings || 0;

  const expFill = document.getElementById('progress-expense');
  const savFill = document.getElementById('progress-savings');

  if (expGoal > 0) {
    const pct = Math.min(100, (exp/expGoal)*100);
    expFill.style.width = pct + '%';
    expFill.classList.toggle('over', exp > expGoal);
    document.getElementById('progress-expense-text').textContent =
      `${yen(exp)} / ${yen(expGoal)} (${Math.round((exp/expGoal)*100)}%)${exp>expGoal?' 🚨':''}`;
  } else {
    expFill.style.width = '0';
    document.getElementById('progress-expense-text').textContent = '目標未設定';
  }

  if (savGoal > 0) {
    const pct = Math.max(0, Math.min(100, (savings/savGoal)*100));
    savFill.style.width = pct + '%';
    document.getElementById('progress-savings-text').textContent =
      `${yen(savings)} / ${yen(savGoal)} (${Math.round((savings/savGoal)*100)}%)${savings>=savGoal?' 🎉':''}`;
  } else {
    savFill.style.width = '0';
    document.getElementById('progress-savings-text').textContent = '目標未設定';
  }

  // Category-level goals
  const list = document.getElementById('category-goals-list');
  list.innerHTML = '';
  const usedByCat = {};
  monthEntries.filter(e=>e.type==='expense').forEach(e => {
    usedByCat[e.categoryId] = (usedByCat[e.categoryId]||0)+e.amount;
  });
  state.categories.expense.forEach(c => {
    const row = document.createElement('div');
    const used = usedByCat[c.id] || 0;
    const limit = state.goals.byCategory[c.id] || 0;
    row.className = 'cg-row' + (limit>0 && used>limit ? ' over' : '');
    row.innerHTML = `
      <span style="font-size:22px">${c.icon}</span>
      <span style="font-weight:700">${c.name}</span>
      <input type="number" min="0" value="${limit || ''}" placeholder="上限" data-cat="${c.id}"/>
      <span class="cg-used">${yen(used)}${limit>0?' / '+yen(limit):''}</span>
    `;
    list.appendChild(row);
    const input = row.querySelector('input');
    input.addEventListener('change', () => {
      const v = Math.max(0, Number(input.value) || 0);
      if (v > 0) state.goals.byCategory[c.id] = v;
      else delete state.goals.byCategory[c.id];
      saveState();
      renderGoals();
    });
  });
}

/* ---------- Settings: categories ---------- */
let catKind = 'expense';

function renderCategoryManager() {
  document.querySelectorAll('.cat-kind-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.kind === catKind);
  });
  const list = document.getElementById('cat-list');
  list.innerHTML = '';
  state.categories[catKind].forEach(c => {
    const el = document.createElement('div');
    el.className = 'cat-row';
    el.style.background = c.color + '33';
    el.innerHTML = `<span style="font-size:18px">${c.icon}</span><span>${c.name}</span><button class="cat-del" data-id="${c.id}">✕</button>`;
    list.appendChild(el);
  });
  list.querySelectorAll('.cat-del').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const usedCount = state.entries.filter(e => e.categoryId === id).length;
      if (usedCount > 0) {
        if (!confirm(`このカテゴリは${usedCount}件の記録で使われています。削除すると記録は「その他」に移ります。よろしい？`)) return;
        const fallback = catKind === 'expense' ? 'other_e' : 'other_i';
        state.entries.forEach(e => { if (e.categoryId === id) e.categoryId = fallback; });
      }
      state.categories[catKind] = state.categories[catKind].filter(c => c.id !== id);
      saveState();
      renderAll();
      toast('カテゴリを削除しました');
    });
  });
}

function addCategory() {
  const name = document.getElementById('new-cat-name').value.trim();
  const icon = document.getElementById('new-cat-icon').value.trim() || '🌼';
  const color = document.getElementById('new-cat-color').value;
  if (!name) { toast('カテゴリ名を入れてね'); return; }
  if (state.categories[catKind].some(c => c.name === name)) { toast('同じ名前があります'); return; }
  state.categories[catKind].push({ id: 'c_'+uid(), name, icon, color });
  document.getElementById('new-cat-name').value = '';
  saveState();
  renderAll();
  toast('カテゴリを追加しました 🌱');
}

/* ---------- Data mgmt ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `kakeibo_${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('エクスポートしました 📤');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.entries)) throw new Error('invalid');
      if (!confirm('既存データを上書きしてインポートします。よろしい？')) return;
      state = { ...state, ...data };
      if (!state.goals) state.goals = { expense: 0, savings: 0, byCategory: {} };
      if (!state.goals.byCategory) state.goals.byCategory = {};
      saveState();
      renderAll();
      toast('インポートしました 📥');
    } catch (e) {
      toast('ファイル形式が正しくありません');
    }
  };
  reader.readAsText(file);
}

function clearAll() {
  if (!confirm('本当にすべてのデータを削除しますか？元に戻せません。')) return;
  if (!confirm('もう一度確認：全データを消去します。よろしいですか？')) return;
  localStorage.removeItem(STORAGE_KEY);
  state = {
    entries: [],
    categories: DEFAULT_CATEGORIES,
    goals: { expense: 0, savings: 0, byCategory: {} },
    theme: 'sunny',
  };
  renderAll();
  toast('データをリセットしました');
}

/* ---------- Theme ---------- */
function applyTheme() {
  document.body.classList.remove('theme-sunny','theme-citrus','theme-peach');
  document.body.classList.add('theme-' + state.theme);
  document.querySelectorAll('.theme-opt').forEach(b => {
    b.classList.toggle('active', b.dataset.theme === state.theme);
  });
}

/* ---------- Tabs ---------- */
function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + tab).classList.add('active');
      if (tab === 'analytics') renderAnalytics();
      if (tab === 'history') renderHistory();
      if (tab === 'goals') renderGoals();
      if (tab === 'settings') renderCategoryManager();
    });
  });
}

/* ---------- Render all ---------- */
function renderAll() {
  renderCategoryPicker();
  renderDashboard();
  renderHistory();
  renderGoals();
  renderCategoryManager();
  // re-render analytics only if visible
  if (document.getElementById('tab-analytics').classList.contains('active')) renderAnalytics();
}

/* ---------- Init ---------- */
function init() {
  loadState();
  applyTheme();
  document.getElementById('entry-date').value = todayStr();

  setupTabs();
  setupKeypad();
  setupTypeToggle();
  updateAmountDisplay();

  document.getElementById('save-btn').addEventListener('click', saveEntry);

  // History controls
  document.querySelectorAll('.period-btn').forEach(b => {
    b.addEventListener('click', () => { histPeriod = b.dataset.period; histCursor = new Date(); renderHistory(); });
  });
  document.getElementById('nav-prev').addEventListener('click', () => shiftHistory(-1));
  document.getElementById('nav-next').addEventListener('click', () => shiftHistory(1));

  // Goals
  document.getElementById('save-goals').addEventListener('click', () => {
    state.goals.expense = Number(document.getElementById('goal-expense').value) || 0;
    state.goals.savings = Number(document.getElementById('goal-savings').value) || 0;
    saveState();
    renderGoals();
    toast('目標を保存しました 🎯');
  });

  // Category manager
  document.querySelectorAll('.cat-kind-btn').forEach(b => {
    b.addEventListener('click', () => { catKind = b.dataset.kind; renderCategoryManager(); });
  });
  document.getElementById('add-cat-btn').addEventListener('click', addCategory);

  // Data mgmt
  document.getElementById('export-btn').addEventListener('click', exportData);
  document.getElementById('import-btn').addEventListener('click', () => document.getElementById('import-file').click());
  document.getElementById('import-file').addEventListener('change', (e) => {
    if (e.target.files[0]) importData(e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('clear-btn').addEventListener('click', clearAll);

  // Theme
  document.querySelectorAll('.theme-opt').forEach(b => {
    b.addEventListener('click', () => {
      state.theme = b.dataset.theme;
      saveState();
      applyTheme();
    });
  });

  // Keyboard
  document.addEventListener('keydown', (e) => {
    if (!document.getElementById('tab-dashboard').classList.contains('active')) return;
    if (e.target.tagName === 'INPUT') return;
    if (/^[0-9]$/.test(e.key)) {
      amount = Math.min(amount*10 + Number(e.key), 99999999);
      updateAmountDisplay();
    } else if (e.key === 'Backspace') {
      amount = Math.floor(amount/10);
      updateAmountDisplay();
    } else if (e.key === 'Enter') {
      saveEntry();
    }
  });

  renderAll();
}

init();
