/* ==========================
   MediTrack — Vanilla JS App
   ========================== */

const qs  = (s, el=document) => el.querySelector(s);
const qsa = (s, el=document) => Array.from(el.querySelectorAll(s));

/* ---------- Elements ---------- */
const app            = qs('#app');
const themeToggle    = qs('#themeToggle');
const authArea       = qs('#authArea');
const authModal      = qs('#authModal');
const authClose      = qs('#authClose');
const tabSignup      = qs('#tabSignup');
const tabLogin       = qs('#tabLogin');
const authTitle      = qs('#authTitle');
const authForm       = qs('#authForm');
const authUsername   = qs('#authUsername');
const authPassword   = qs('#authPassword');
const authSubmit     = qs('#authSubmit');

const patientName    = qs('#patientName');
const patientAge     = qs('#patientAge');
const patientBlood   = qs('#patientBlood');
const savePatientBtn = qs('#savePatientBtn');

const addMedForm     = qs('#addMedForm');
const medName        = qs('#medName');
const medDose        = qs('#medDose');
const medTime        = qs('#medTime');

const markAllDoneBtn = qs('#markAllDoneBtn');
const clearTodayBtn  = qs('#clearTodayBtn');
const exportCsvBtn   = qs('#exportCsvBtn');

const medList        = qs('#medList');

const monthLabel     = qs('#monthLabel');
const calendarGrid   = qs('#calendarGrid');
const prevMonthBtn   = qs('#prevMonth');
const nextMonthBtn   = qs('#nextMonth');

const historyList    = qs('#historyList');

/* ---------- State ---------- */
let theme       = localStorage.getItem('theme') || 'light';
let currentUser = localStorage.getItem('currentUser') || null;
let authMode    = 'signup';
let currentMonth = new Date();

/* ---------- Helpers ---------- */
const storageKey = (k) => `${k}:${currentUser}`;

const getJSON = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};
const setJSON = (key, val) => localStorage.setItem(key, JSON.stringify(val));

const todayISO = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day:'2-digit', month:'short', year:'numeric' });

async function sha256(str) {
  const enc = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2,'0')).join('');
}

/* ---------- Theme ---------- */
function applyTheme() {
  document.body.classList.toggle('dark', theme === 'dark');
  themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('theme', theme);
}
themeToggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
});
applyTheme();

/* ---------- Auth UI ---------- */
function renderAuthArea() {
  if (!currentUser) {
    authArea.innerHTML = `
      <button class="btn" id="openLogin">Login</button>
      <button class="btn primary" id="openSignup">Sign up</button>
    `;
    qs('#openLogin').addEventListener('click', () => openAuth('login'));
    qs('#openSignup').addEventListener('click', () => openAuth('signup'));
  } else {
    const patients = getJSON(storageKey('patient'), {});
    const display = patients?.name ? patients.name.split(' ')[0] : currentUser;
    authArea.innerHTML = `
      <span class="badge" title="Logged in">${display}</span>
      <button class="btn" id="logoutBtn" title="Sign out">Logout</button>
    `;
    qs('#logoutBtn').addEventListener('click', () => {
      localStorage.removeItem('currentUser');
      currentUser = null;
      app.classList.add('hidden');
      renderAuthArea();
      openAuth('login');
    });
  }
}

function openAuth(mode='signup') {
  authMode = mode;
  authTitle.textContent = mode === 'signup' ? 'Sign up' : 'Login';
  authSubmit.textContent = mode === 'signup' ? 'Create account' : 'Login';
  tabSignup.classList.toggle('active', mode === 'signup');
  tabLogin.classList.toggle('active', mode === 'login');
  authUsername.value = ''; authPassword.value = '';
  authModal.showModal();
}
authClose.addEventListener('click', () => authModal.close());
tabSignup.addEventListener('click', () => openAuth('signup'));
tabLogin  .addEventListener('click', () => openAuth('login'));

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = authUsername.value.trim();
  const p = authPassword.value;
  if (!u || !p) return;

  const users = getJSON('users', {});
  if (authMode === 'signup') {
    if (users[u]) { alert('Username already exists.'); return; }
    users[u] = { pass: await sha256(p) };
    setJSON('users', users);
  } else {
    if (!users[u]) { alert('No such user. Please sign up.'); return; }
    const ok = users[u].pass === await sha256(p);
    if (!ok) { alert('Wrong password.'); return; }
  }
  currentUser = u;
  localStorage.setItem('currentUser', currentUser);
  authModal.close();
  renderAuthArea();
  bootstrapUserData();
  app.classList.remove('hidden');
  renderAll();
});

/* ---------- User data bootstrapping ---------- */
function bootstrapUserData() {
  if (!currentUser) return;
  if (!getJSON(storageKey('patient'), null)) setJSON(storageKey('patient'), { name:'', age:'', blood:'' });
  if (!getJSON(storageKey('meds'), null)) setJSON(storageKey('meds'), []);
  if (!getJSON(storageKey('history'), null)) setJSON(storageKey('history'), {}); // { 'YYYY-MM-DD': [ { name, time, dose, at } ] }
}

/* ---------- Patient ---------- */
qs('#savePatientBtn').addEventListener('click', () => {
  const obj = {
    name: patientName.value.trim(),
    age: patientAge.value.trim(),
    blood: patientBlood.value.trim()
  };
  setJSON(storageKey('patient'), obj);
  alert('Patient saved.');
});

/* ---------- Medicines ---------- */
addMedForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = medName.value.trim();
  const dose = medDose.value.trim();
  const time = medTime.value;
  if (!name || !time) return;

  const meds = getJSON(storageKey('meds'), []);
  meds.push({ id: crypto.randomUUID(), name, dose, time });
  setJSON(storageKey('meds'), meds);

  requestNotifPermission();
  scheduleIfToday(name, time);

  medName.value = ''; medDose.value = ''; medTime.value = '';
  renderMedList();
});

function deleteMed(id) {
  const meds = getJSON(storageKey('meds'), []);
  setJSON(storageKey('meds'), meds.filter(m => m.id !== id));
  renderMedList();
}

/* Haptic + Confetti micro-interactions */
function haptic(ms=20){ if (navigator.vibrate) navigator.vibrate(ms); }
function confetti(x=window.innerWidth/2, y=80, n=24){
  const d = document.createElement('div'); d.style.position='fixed'; d.style.inset=0; d.style.pointerEvents='none';
  for(let i=0;i<n;i++){
    const s = document.createElement('span');
    s.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:8px;height:8px;border-radius:2px;
      background:hsl(${Math.random()*360} 90% 55%); transform:translate(-50%,-50%);
      animation: pop 700ms ease-out forwards;`;
    s.style.setProperty('--dx', (Math.random()*2-1)*140+'px');
    s.style.setProperty('--dy', (Math.random()*-1)*200-60+'px');
    d.appendChild(s);
  }
  document.body.appendChild(d);
  setTimeout(()=>d.remove(), 750);
}

function markDone(id) {
  haptic(15);
  const meds = getJSON(storageKey('meds'), []);
  const med = meds.find(m => m.id === id);
  if (!med) return;
  const hist = getJSON(storageKey('history'), {});
  const d = todayISO();
  hist[d] = hist[d] || [];
  hist[d].push({
    name: med.name, time: med.time, dose: med.dose,
    at: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
  });
  setJSON(storageKey('history'), hist);
  renderCalendar();
  renderHistory();
  confetti(window.innerWidth/2, 100, 30);
  alert(`Marked done: ${med.name}`);
}

markAllDoneBtn.addEventListener('click', () => {
  const meds = getJSON(storageKey('meds'), []);
  if (!meds.length) { alert('No medicines to mark.'); return; }
  const hist = getJSON(storageKey('history'), {});
  const d = todayISO();
  hist[d] = hist[d] || [];
  meds.forEach(m => {
    hist[d].push({
      name: m.name, time: m.time, dose: m.dose,
      at: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
    });
  });
  setJSON(storageKey('history'), hist);
  renderCalendar();
  renderHistory();
  confetti(window.innerWidth/2, 100, 50);
  alert('All medicines marked as done for today.');
});

clearTodayBtn.addEventListener('click', () => {
  const d = todayISO();
  const hist = getJSON(storageKey('history'), {});
  if (!hist[d]?.length) { alert('No records for today.'); return; }
  if (confirm('Clear today’s tracking records?')) {
    delete hist[d];
    setJSON(storageKey('history'), hist);
    renderCalendar();
    renderHistory();
  }
});

exportCsvBtn.addEventListener('click', () => {
  const hist = getJSON(storageKey('history'), {});
  const rows = [['Date','Time (set)','Medicine','Dose/Notes','Marked at']];
  Object.keys(hist).sort().forEach(date => {
    hist[date].forEach(item => rows.push([date, item.time, item.name, item.dose || '', item.at || '']));
  });
  const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `meditrack_${currentUser}_${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
});

/* ---------- Notifications ---------- */
function requestNotifPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') Notification.requestPermission();
}
function scheduleIfToday(name, timeStr) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const [hh, mm] = timeStr.split(':').map(Number);
  const now = new Date();
  const when = new Date();
  when.setHours(hh, mm, 0, 0);
  const delay = when - now;
  if (delay > 0) {
    setTimeout(() => {
      new Notification('Medicine Reminder', { body: `Time to take ${name}` });
    }, delay);
  }
}

/* ---------- Renderers ---------- */
function renderPatient() {
  const p = getJSON(storageKey('patient'), { name:'', age:'', blood:'' });
  patientName.value  = p.name || '';
  patientAge.value   = p.age || '';
  patientBlood.value = p.blood || '';
}

function renderMedList() {
  const meds = getJSON(storageKey('meds'), []);
  if (!meds.length) {
    medList.innerHTML = `<div class="muted">No medicines added yet.</div>`;
    return;
  }
  medList.innerHTML = meds.map(m => `
    <div class="med-card" data-id="${m.id}">
      <div>
        <div class="med-name">${m.name}</div>
        <div class="med-notes">${m.dose ? m.dose : ''}</div>
      </div>
      <span class="badge" title="Scheduled time">${m.time}</span>
      <button class="small-icon done" data-action="done" title="Mark done">✔</button>
      <button class="small-icon del" data-action="del" title="Delete">🗑</button>
    </div>
  `).join('');

  qsa('.med-card').forEach(row => {
    row.addEventListener('click', (e) => {
      const id = row.getAttribute('data-id');
      const act = e.target.getAttribute('data-action');
      if (act === 'del') deleteMed(id);
      if (act === 'done') markDone(id);
    });
  });
}

function renderCalendar() {
  calendarGrid.innerHTML = '';
  const view = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
  const ym = view.getMonth();
  const label = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  monthLabel.textContent = label;

  const firstDay = new Date(view);
  const startIdx = firstDay.getDay(); // 0=Sun
  const daysInMonth = new Date(view.getFullYear(), ym+1, 0).getDate();

  const hist = getJSON(storageKey('history'), {});
  const todayStr = new Date().toDateString();

  for (let i=0; i<startIdx; i++) {
    const cell = document.createElement('div');
    cell.className = 'cal-cell muted';
    calendarGrid.appendChild(cell);
  }
  for (let d=1; d<=daysInMonth; d++) {
    const cell = document.createElement('div');
    const hue = 200 + Math.floor((d/daysInMonth)*160); // blue -> violet
    cell.className = 'cal-cell';
    cell.style.background = `linear-gradient(135deg, hsl(${hue} 90% 45%), hsl(${(hue+30)%360} 80% 55%))`;
    const iso = `${view.getFullYear()}-${String(ym+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const count = (hist[iso]?.length || 0);

    cell.innerHTML = `
      <div class="count" ${count ? '' : 'style="background:#9ca3af"'}>${count}</div>
      <div>${d}</div>
      ${ (todayStr === new Date(view.getFullYear(), ym, d).toDateString()) ? '<div class="today-outline"></div>' : '' }
    `;
    calendarGrid.appendChild(cell);
  }
}

function renderHistory() {
  const hist = getJSON(storageKey('history'), {});
  const keys = Object.keys(hist).sort();
  if (!keys.length) {
    historyList.innerHTML = `<div class="muted">No tracking records yet.</div>`;
    return;
  }
  historyList.innerHTML = keys.map(d => `
    <div class="h-row">
      <div class="h-date">${fmtDate(d)}</div>
      <div class="h-items">
        ${hist[d].map(it => `<span class="h-chip">${it.name} • ${it.time}${it.at ? ` • ✅ ${it.at}` : ''}</span>`).join('')}
      </div>
    </div>
  `).join('');
}

function renderAll() {
  if (!currentUser) return;
  renderPatient();
  renderMedList();
  renderCalendar();
  renderHistory();
}

/* ---------- Calendar Navigation ---------- */
prevMonthBtn.addEventListener('click', () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth()-1, 1);
  renderCalendar();
});
nextMonthBtn.addEventListener('click', () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth()+1, 1);
  renderCalendar();
});

/* ---------- Notifications ---------- */
function requestNotifPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') Notification.requestPermission();
}

/* ---------- Init ---------- */
(function init() {
  renderAuthArea();
  if (!currentUser) {
    openAuth('signup');
  } else {
    bootstrapUserData();
    app.classList.remove('hidden');
    renderAll();
  }
})();
