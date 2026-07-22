// ===================== HeroTrack =====================
// Kids daily routine & monthly progress tracker.
// Vanilla JS, persisted to localStorage. No build step required.
// =======================================================

const STORAGE_KEY = "herotrack_state_v1";
const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

/** @typedef {{id:string,name:string,completed:boolean}} Mission */
/** @typedef {{id:string,name:string,avatar:string|null,tasks:Mission[],dailyPct:number[]}} Child */

let state = {
  children: /** @type {Child[]} */ ([]),
  history: /** @type {Record<string,{weeks:Record<string,{completed:number,total:number}>}>} */ ({}),
  lastWeek: getISOWeekKey(),
};

// ---------- ISO week helpers ----------
function getISOWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function todayIndexMonFirst() {
  return (new Date().getDay() + 6) % 7; // 0 = Monday ... 6 = Sunday
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

// ---------- Persistence ----------
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error("Could not save HeroTrack data:", e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = {
        children: parsed.children || [],
        history: parsed.history || {},
        lastWeek: parsed.lastWeek || getISOWeekKey(),
      };
    }
  } catch (e) {
    console.error("Could not load saved HeroTrack data:", e);
  }
}

// ---------- Auto weekly reset engine ----------
function checkAndAutoResetWeek() {
  const current = getISOWeekKey();
  if (current === state.lastWeek) return;

  state.children.forEach((child) => archiveWeeklyStats(child, state.lastWeek));
  state.children.forEach((child) => {
    child.tasks.forEach((t) => (t.completed = false));
    child.dailyPct = [0, 0, 0, 0, 0, 0, 0];
  });
  state.lastWeek = current;
  saveState();
  showToast("🗓️ New week started! Missions reset, last week saved to Reports.");
  renderAll();
}

function archiveWeeklyStats(child, weekKey) {
  if (!state.history[child.name]) state.history[child.name] = { weeks: {} };
  const completed = child.tasks.filter((t) => t.completed).length;
  const total = child.tasks.length;
  state.history[child.name].weeks[weekKey] = { completed, total };
}

// Keep the *current* week's live snapshot in history too, so the report
// reflects in-progress performance, not just fully-completed weeks.
function syncLiveHistory(child) {
  archiveWeeklyStats(child, getISOWeekKey());
}

// ---------- Mutations ----------
function addChild(name) {
  checkAndAutoResetWeek();
  const trimmed = name.trim();
  if (!trimmed) return;
  state.children.push({
    id: uid(),
    name: trimmed,
    avatar: null,
    tasks: [],
    dailyPct: [0, 0, 0, 0, 0, 0, 0],
  });
  saveState();
  renderAll();
}

function removeChild(childId) {
  state.children = state.children.filter((c) => c.id !== childId);
  saveState();
  renderAll();
}

function renameChild(childId, newName) {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  const oldName = child.name;
  if (oldName === trimmed) return;
  if (state.history[oldName]) {
    state.history[trimmed] = state.history[oldName];
    delete state.history[oldName];
  }
  child.name = trimmed;
  saveState();
  renderAll();
}

function setAvatar(childId, dataUrl) {
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  child.avatar = dataUrl;
  saveState();
  renderChild(child);
}

function addMission(childId, text) {
  checkAndAutoResetWeek();
  const trimmed = text.trim();
  if (!trimmed) return;
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  child.tasks.push({ id: uid(), name: trimmed, completed: false });
  updateChildProgress(child);
  saveState();
  renderChild(child);
}

function toggleMission(childId, missionId) {
  checkAndAutoResetWeek();
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  const task = child.tasks.find((t) => t.id === missionId);
  if (!task) return;
  task.completed = !task.completed;
  updateChildProgress(child);
  saveState();
  renderChild(child);
}

function renameMission(childId, missionId, newName) {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const child = state.children.find((c) => c.id === childId);
  const task = child?.tasks.find((t) => t.id === missionId);
  if (!task) return;
  task.name = trimmed;
  saveState();
  renderChild(child);
}

function removeMission(childId, missionId) {
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  child.tasks = child.tasks.filter((t) => t.id !== missionId);
  updateChildProgress(child);
  saveState();
  renderChild(child);
}

function resetChildWeek(childId) {
  const child = state.children.find((c) => c.id === childId);
  if (!child) return;
  child.tasks.forEach((t) => (t.completed = false));
  updateChildProgress(child);
  saveState();
  renderChild(child);
}

function updateChildProgress(child) {
  const total = child.tasks.length;
  const completed = child.tasks.filter((t) => t.completed).length;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  child.dailyPct[todayIndexMonFirst()] = pct;
  syncLiveHistory(child);
}

// ---------- Rendering: Daily view ----------
const childrenListEl = document.getElementById("children-list");
const emptyStateEl = document.getElementById("empty-state");
const childCardTpl = document.getElementById("child-card-template");
const missionRowTpl = document.getElementById("mission-row-template");

const childCardElsById = new Map();

function renderAll() {
  renderChildren();
  if (!document.getElementById("report-view").classList.contains("hidden")) {
    renderReport();
  }
}

function renderChildren() {
  emptyStateEl.classList.toggle("hidden", state.children.length > 0);
  childrenListEl.innerHTML = "";
  childCardElsById.clear();

  state.children.forEach((child) => {
    const node = childCardTpl.content.firstElementChild.cloneNode(true);
    node.dataset.id = child.id;
    childrenListEl.appendChild(node);
    childCardElsById.set(child.id, node);
    wireChildCard(child, node);
    renderChild(child);
  });
}

function wireChildCard(child, node) {
  const avatarInput = node.querySelector(".avatar-input");
  avatarInput.addEventListener("change", () => {
    const file = avatarInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setAvatar(child.id, reader.result);
    reader.readAsDataURL(file);
  });

  const nameEl = node.querySelector(".child-name");
  const startRename = () => {
    const newName = prompt("Update hero's name:", child.name);
    if (newName !== null) renameChild(child.id, newName);
  };
  nameEl.addEventListener("dblclick", startRename);
  nameEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") startRename();
  });

  node.querySelector(".btn-remove-child").addEventListener("click", () => {
    if (confirm(`Remove ${child.name} and all their missions?`)) removeChild(child.id);
  });

  const missionForm = node.querySelector(".mission-form");
  const missionInput = node.querySelector(".mission-input");
  missionForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addMission(child.id, missionInput.value);
    missionInput.value = "";
  });

  node.querySelector(".ring-reset").addEventListener("click", () => {
    resetChildWeek(child.id);
  });
}

function renderChild(child) {
  const node = childCardElsById.get(child.id);
  if (!node) return;

  // Avatar
  const img = node.querySelector(".avatar-img");
  const fallback = node.querySelector(".avatar-fallback");
  if (child.avatar) {
    img.src = child.avatar;
    img.classList.remove("hidden");
    fallback.classList.add("hidden");
  } else {
    img.classList.add("hidden");
    fallback.classList.remove("hidden");
  }

  node.querySelector(".child-name").textContent = child.name;

  // Missions
  const list = node.querySelector(".mission-list");
  list.innerHTML = "";
  child.tasks.forEach((task) => {
    const row = missionRowTpl.content.firstElementChild.cloneNode(true);
    const pill = row.querySelector(".mission-pill");
    const icon = row.querySelector(".mission-icon");
    const text = row.querySelector(".mission-text");

    text.textContent = task.name;
    pill.classList.toggle("completed", task.completed);
    icon.textContent = task.completed ? "✅" : "📌";

    pill.addEventListener("click", () => toggleMission(child.id, task.id));
    pill.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      const newName = prompt("Update mission name:", task.name);
      if (newName !== null) renameMission(child.id, task.id, newName);
    });
    row.querySelector(".mission-delete").addEventListener("click", () => removeMission(child.id, task.id));

    list.appendChild(row);
  });

  // Daily bars
  const barsWrap = node.querySelector(".bars");
  barsWrap.innerHTML = "";
  const todayIdx = todayIndexMonFirst();
  DAY_LABELS.forEach((label, i) => {
    const col = document.createElement("div");
    col.className = "day-col" + (i === todayIdx ? " is-today" : "");
    col.innerHTML = `
      <div class="day-bar-track"><div class="day-bar-fill" style="height:${child.dailyPct[i] || 0}%"></div></div>
      <span class="day-label">${label}</span>
    `;
    barsWrap.appendChild(col);
  });

  // Weekly ring
  const total = child.tasks.length;
  const completed = child.tasks.filter((t) => t.completed).length;
  const weeklyPct = total ? Math.min(100, Math.round((completed / Math.max(total, 5)) * 100)) : 0;
  const ringFill = node.querySelector(".ring-fill");
  const circumference = 2 * Math.PI * 45;
  ringFill.style.strokeDasharray = `${circumference}`;
  ringFill.style.strokeDashoffset = `${circumference * (1 - weeklyPct / 100)}`;
  node.querySelector(".ring-pct").textContent = `${weeklyPct}% weekly`;
}

// ---------- Rendering: Report view ----------
const reportListEl = document.getElementById("report-list");
const reportEmptyEl = document.getElementById("report-empty");
const reportCardTpl = document.getElementById("report-card-template");

function renderReport() {
  reportListEl.innerHTML = "";
  const hasAnyData = state.children.length > 0 || Object.keys(state.history).length > 0;
  reportEmptyEl.classList.toggle("hidden", hasAnyData);
  if (!hasAnyData) return;

  state.children.forEach((child) => {
    const node = reportCardTpl.content.firstElementChild.cloneNode(true);
    node.querySelector(".report-name").textContent = child.name;

    const weeks = state.history[child.name]?.weeks || {};
    const weekEntries = Object.entries(weeks);
    const totalCompleted = weekEntries.reduce((sum, [, w]) => sum + w.completed, 0);
    const totalPossible = weekEntries.reduce((sum, [, w]) => sum + w.total, 0);
    const monthlyPct = totalPossible > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0;

    node.querySelector(".bar-fill").style.width = `${monthlyPct}%`;
    node.querySelector(".report-monthly-stats").textContent =
      `${monthlyPct}% completion (${totalCompleted} missions finished)`;

    const weekListEl = node.querySelector(".week-list");
    const recentWeeks = weekEntries.sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 4);
    if (recentWeeks.length === 0) {
      weekListEl.innerHTML = `<li style="color:var(--muted)">No weekly data yet.</li>`;
    } else {
      recentWeeks.forEach(([weekCode, w]) => {
        const pct = w.total > 0 ? Math.round((w.completed / w.total) * 100) : 0;
        const li = document.createElement("li");
        li.innerHTML = `<span class="week-code">• Week ${weekCode}:</span> ${pct}% (${w.completed}/${w.total} missions)`;
        weekListEl.appendChild(li);
      });
    }

    reportListEl.appendChild(node);
  });
}

// ---------- View switching ----------
const dailyViewEl = document.getElementById("daily-view");
const reportViewEl = document.getElementById("report-view");
const btnDailyView = document.getElementById("btn-daily-view");
const btnReportView = document.getElementById("btn-report-view");

function showDailyView() {
  reportViewEl.classList.add("hidden");
  dailyViewEl.classList.remove("hidden");
  btnDailyView.classList.add("is-active");
  btnReportView.classList.remove("is-active");
}

function showReportView() {
  dailyViewEl.classList.add("hidden");
  reportViewEl.classList.remove("hidden");
  btnReportView.classList.add("is-active");
  btnDailyView.classList.remove("is-active");
  renderReport();
}

btnDailyView.addEventListener("click", showDailyView);
btnReportView.addEventListener("click", showReportView);

// ---------- Toast ----------
let toastTimer = null;
function showToast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
}

// ---------- Add-child form ----------
document.getElementById("add-child-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("child-name-input");
  addChild(input.value);
  input.value = "";
});

// ---------- Init ----------
function init() {
  loadState();
  checkAndAutoResetWeek(); // catch up on any missed week rollovers
  renderAll();
  // Re-check periodically in case the tab stays open across a Monday.
  setInterval(checkAndAutoResetWeek, 60 * 1000);
}

init();
