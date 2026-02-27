'use strict';

// ─────────────────────────────────── Constants ──
const POSITIONS           = ['P','C','1B','2B','3B','SS','LF','CF','RF','DH','Bench'];
const MAX_LINEUP          = 9;
const MAX_INNINGS         = 6;
const MAX_PITCH_INNINGS   = 2;
const STORAGE_KEY         = 'll_lineup_v1';

// ─────────────────────────────────── State ──
let state = {
  players:   [],  // { id, name, number }
  lineup:    [],  // player ids in batting order
  positions: {},  // { playerId: positionString }
  pitching:  {},  // { inning (1-6): playerId }
};

let nextId = 1;

// ─────────────────────────────────── Persistence ──
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, nextId }));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state  = parsed.state;
    nextId = parsed.nextId || 1;
    // Migrate older saves that lack pitching
    if (!state.pitching) state.pitching = {};
  } catch (_) { /* ignore corrupt data */ }
}

// ─────────────────────────────────── Helpers ──
function getPlayer(id) { return state.players.find(p => p.id === id); }
function inLineup(id)  { return state.lineup.includes(id); }
function getInningsPitched(pid) {
  let count = 0;
  for (let i = 1; i <= MAX_INNINGS; i++) {
    if (state.pitching[i] === pid) count++;
  }
  return count;
}

// ─────────────────────────────────── Roster ──
function renderRoster() {
  const ul = document.getElementById('roster-list');
  ul.innerHTML = '';
  if (!state.players.length) {
    ul.innerHTML = '<li class="empty-msg">No players yet. Add one above.</li>';
    return;
  }
  for (const p of state.players) {
    const li = document.createElement('li');
    li.className = 'roster-item' + (inLineup(p.id) ? ' in-lineup' : '');
    li.dataset.id = p.id;

    const jersey = document.createElement('span');
    jersey.className = 'jersey';
    jersey.textContent = p.number !== '' ? `#${p.number}` : '--';

    const name = document.createElement('span');
    name.className = 'player-name';
    name.textContent = p.name;

    const actions = document.createElement('span');
    actions.style.display = 'flex';
    actions.style.gap = '4px';
    actions.style.alignItems = 'center';

    if (inLineup(p.id)) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = `#${state.lineup.indexOf(p.id) + 1}`;
      actions.appendChild(badge);
    } else if (state.lineup.length < MAX_LINEUP) {
      const addBtn = document.createElement('button');
      addBtn.className = 'btn btn-primary';
      addBtn.style.padding = '3px 9px';
      addBtn.style.fontSize = '.78rem';
      addBtn.textContent = '+ Lineup';
      addBtn.onclick = () => addToLineup(p.id);
      actions.appendChild(addBtn);
    }

    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn-icon';
    removeBtn.title = 'Remove player';
    removeBtn.textContent = '✕';
    removeBtn.onclick = () => removePlayer(p.id);
    actions.appendChild(removeBtn);

    li.appendChild(jersey);
    li.appendChild(name);
    li.appendChild(actions);
    ul.appendChild(li);
  }
}

function addPlayer(name, number) {
  state.players.push({ id: nextId++, name: name.trim(), number: number.trim() });
  saveState();
  renderAll();
}

function removePlayer(id) {
  state.players = state.players.filter(p => p.id !== id);
  state.lineup  = state.lineup.filter(i => i !== id);
  delete state.positions[id];
  for (let i = 1; i <= MAX_INNINGS; i++) {
    if (state.pitching[i] === id) delete state.pitching[i];
  }
  saveState();
  renderAll();
}

// ─────────────────────────────────── Lineup ──
function addToLineup(id) {
  if (state.lineup.length >= MAX_LINEUP || inLineup(id)) return;
  state.lineup.push(id);
  saveState();
  renderAll();
}

function removeFromLineup(id) {
  state.lineup = state.lineup.filter(i => i !== id);
  delete state.positions[id];
  saveState();
  renderAll();
}

// ─── Drag-and-drop for batting order ───
let dragSrcIndex  = null;
let touchDragIdx  = null;   // active touch-drag source index
let touchClone    = null;   // floating clone element
let touchOffsetY  = 0;      // finger offset within the dragged row

function renderLineup() {
  const ol   = document.getElementById('batting-order');
  const hint = document.getElementById('lineup-empty');
  ol.innerHTML = '';

  if (!state.lineup.length) {
    hint.style.display = '';
    return;
  }
  hint.style.display = 'none';

  state.lineup.forEach((pid, idx) => {
    const player = getPlayer(pid);
    if (!player) return;
    const li = document.createElement('li');
    li.className = 'lineup-slot filled';
    li.draggable = true;
    li.dataset.index = idx;

    const num = document.createElement('span');
    num.className = 'order-num';
    num.textContent = idx + 1;

    const name = document.createElement('span');
    name.className = 'slot-name';
    name.textContent = player.name;

    const jersey = document.createElement('span');
    jersey.className = 'slot-jersey';
    jersey.textContent = player.number ? `#${player.number}` : '';

    const pos = state.positions[pid] || '';
    const posBadge = document.createElement('span');
    posBadge.className = 'slot-pos-badge';
    posBadge.textContent = pos || '—';
    posBadge.style.background = pos && pos !== 'Bench' ? 'var(--green)' : '#aaa';

    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn-icon';
    removeBtn.title = 'Remove from lineup';
    removeBtn.textContent = '✕';
    removeBtn.onclick = (e) => { e.stopPropagation(); removeFromLineup(pid); };

    li.appendChild(num);
    li.appendChild(name);
    li.appendChild(jersey);
    li.appendChild(posBadge);
    li.appendChild(removeBtn);

    // Drag events
    li.addEventListener('dragstart', (e) => {
      dragSrcIndex = idx;
      li.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      document.querySelectorAll('.lineup-slot').forEach(el => el.classList.remove('drag-over'));
    });
    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      li.classList.add('drag-over');
    });
    li.addEventListener('dragleave', () => li.classList.remove('drag-over'));
    li.addEventListener('drop', (e) => {
      e.preventDefault();
      li.classList.remove('drag-over');
      const targetIndex = parseInt(li.dataset.index, 10);
      if (dragSrcIndex === null || dragSrcIndex === targetIndex) return;
      const moved = state.lineup.splice(dragSrcIndex, 1)[0];
      state.lineup.splice(targetIndex, 0, moved);
      dragSrcIndex = null;
      saveState();
      renderAll();
    });

    // ── Touch drag events (iOS Safari / mobile) ──
    li.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const rect  = li.getBoundingClientRect();
      touchOffsetY  = touch.clientY - rect.top;
      touchDragIdx  = idx;

      // Create a floating visual clone
      touchClone = li.cloneNode(true);
      touchClone.style.cssText = [
        'position:fixed',
        `left:${rect.left}px`,
        `top:${rect.top}px`,
        `width:${rect.width}px`,
        'opacity:0.85',
        'pointer-events:none',
        'z-index:9999',
        'box-shadow:0 6px 20px rgba(0,0,0,.3)',
        'transform:scale(1.03)',
        'border-radius:8px',
      ].join(';');
      document.body.appendChild(touchClone);
      li.classList.add('dragging');
      e.preventDefault();
    }, { passive: false });

    li.addEventListener('touchmove', (e) => {
      if (touchDragIdx === null || !touchClone) return;
      const touch = e.touches[0];
      touchClone.style.top = `${touch.clientY - touchOffsetY}px`;

      // Identify the slot under the finger (hide clone first so it isn't picked)
      touchClone.style.display = 'none';
      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      touchClone.style.display = '';

      document.querySelectorAll('.lineup-slot').forEach(s => s.classList.remove('drag-over'));
      const target = el && el.closest('.lineup-slot.filled');
      if (target && target !== li) target.classList.add('drag-over');

      e.preventDefault();
    }, { passive: false });

    const finishTouchDrag = (e) => {
      if (touchDragIdx === null) return;
      const srcIdx = touchDragIdx;
      touchDragIdx = null;

      if (touchClone) { touchClone.remove(); touchClone = null; }
      li.classList.remove('dragging');
      document.querySelectorAll('.lineup-slot').forEach(s => s.classList.remove('drag-over'));

      const touch = e.changedTouches && e.changedTouches[0];
      if (!touch) return;

      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      const target = el && el.closest('.lineup-slot.filled');
      if (!target || target === li) return;

      const targetIndex = parseInt(target.dataset.index, 10);
      if (isNaN(targetIndex) || targetIndex === srcIdx) return;

      const moved = state.lineup.splice(srcIdx, 1)[0];
      state.lineup.splice(targetIndex, 0, moved);
      saveState();
      renderAll();
    };

    li.addEventListener('touchend',    finishTouchDrag);
    li.addEventListener('touchcancel', finishTouchDrag);

    ol.appendChild(li);
  });

  // Empty slots (visual fill to 9)
  for (let i = state.lineup.length; i < MAX_LINEUP; i++) {
    const li = document.createElement('li');
    li.className = 'lineup-slot';
    const num = document.createElement('span');
    num.className = 'order-num';
    num.textContent = i + 1;
    const ph = document.createElement('span');
    ph.className = 'slot-name';
    ph.style.color = 'var(--muted)';
    ph.style.fontStyle = 'italic';
    ph.textContent = 'Empty — add from roster';
    li.appendChild(num);
    li.appendChild(ph);
    ol.appendChild(li);
  }
}

// ─────────────────────────────────── Positions ──
function renderPositions() {
  const tbody  = document.getElementById('positions-body');
  const empty  = document.getElementById('positions-empty');
  const table  = document.getElementById('positions-table');

  tbody.innerHTML = '';

  if (!state.lineup.length) {
    empty.style.display = '';
    table.style.display = 'none';
    updateFieldDiagram();
    return;
  }
  empty.style.display = 'none';
  table.style.display = '';

  // Track used positions to warn duplicates
  const posCount = {};
  for (const pid of state.lineup) {
    const pos = state.positions[pid];
    if (pos) posCount[pos] = (posCount[pos] || 0) + 1;
  }

  state.lineup.forEach((pid, idx) => {
    const player = getPlayer(pid);
    if (!player) return;
    const tr = document.createElement('tr');

    const tdNum = document.createElement('td');
    tdNum.textContent = idx + 1;
    tdNum.style.fontWeight = '700';
    tdNum.style.color = 'var(--green)';

    const tdName = document.createElement('td');
    tdName.textContent = player.name + (player.number ? ` #${player.number}` : '');

    const tdPos = document.createElement('td');
    const sel = document.createElement('select');
    sel.className = 'pos-select' + (state.positions[pid] ? ' assigned' : '');

    const blankOpt = document.createElement('option');
    blankOpt.value = '';
    blankOpt.textContent = '— Select —';
    sel.appendChild(blankOpt);

    for (const pos of POSITIONS) {
      const opt = document.createElement('option');
      opt.value = pos;
      opt.textContent = pos;
      // Warn if position already used by another player
      if (posCount[pos] > 1 && state.positions[pid] === pos) {
        opt.textContent = `${pos} ⚠ duplicate`;
      }
      if (state.positions[pid] === pos) opt.selected = true;
      sel.appendChild(opt);
    }

    sel.onchange = () => {
      if (sel.value) {
        state.positions[pid] = sel.value;
        sel.classList.add('assigned');
      } else {
        delete state.positions[pid];
        sel.classList.remove('assigned');
      }
      saveState();
      renderAll();
    };

    tdPos.appendChild(sel);
    tr.appendChild(tdNum);
    tr.appendChild(tdName);
    tr.appendChild(tdPos);
    tbody.appendChild(tr);
  });

  updateFieldDiagram();
}

function updateFieldDiagram() {
  // Reset all labels
  const fieldPositions = ['P','C','1B','2B','3B','SS','LF','CF','RF'];
  for (const pos of fieldPositions) {
    const el = document.getElementById(`pos-${pos}`);
    if (el) el.classList.remove('has-player');
  }

  const legend = document.getElementById('field-legend');
  legend.innerHTML = '';

  for (const pid of state.lineup) {
    const pos    = state.positions[pid];
    const player = getPlayer(pid);
    if (!pos || !player) continue;

    const el = document.getElementById(`pos-${pos}`);
    if (el) el.classList.add('has-player');

    if (pos !== 'DH' && pos !== 'Bench') {
      const entry = document.createElement('div');
      entry.className = 'legend-entry';
      entry.innerHTML = `<span class="legend-dot"></span>
        <span class="legend-pos">${pos}</span>
        <span class="legend-name">${player.name}</span>`;
      legend.appendChild(entry);
    }
  }
}

// ─────────────────────────────────── Pitching ──
function renderPitching() {
  const gridEl    = document.getElementById('inning-grid');
  const summaryEl = document.getElementById('pitching-summary');
  const emptyEl   = document.getElementById('pitching-empty');

  gridEl.innerHTML    = '';
  summaryEl.innerHTML = '';

  if (!state.players.length) {
    emptyEl.style.display = '';
    gridEl.style.display  = 'none';
    return;
  }
  emptyEl.style.display = 'none';
  gridEl.style.display  = '';

  // ── Inning cards
  for (let inning = 1; inning <= MAX_INNINGS; inning++) {
    const assignedPid = state.pitching[inning] || null;
    const overLimit   = assignedPid && getInningsPitched(assignedPid) > MAX_PITCH_INNINGS;

    const card = document.createElement('div');
    card.className = 'inning-card'
      + (assignedPid ? ' filled' : '')
      + (overLimit   ? ' over-limit' : '');

    const label = document.createElement('div');
    label.className = 'inning-label';
    label.textContent = `Inning ${inning}`;

    const sel = document.createElement('select');
    sel.className = 'pitcher-select' + (assignedPid ? ' assigned' : '');

    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = '— Select —';
    sel.appendChild(blank);

    for (const p of state.players) {
      const count = getInningsPitched(p.id);
      const opt   = document.createElement('option');
      opt.value   = p.id;
      let label   = p.name + (p.number ? ` #${p.number}` : '') + ` (${count}/${MAX_PITCH_INNINGS})`;
      if (count > MAX_PITCH_INNINGS) label += ' ⚠';
      opt.textContent = label;
      if (assignedPid === p.id) opt.selected = true;
      sel.appendChild(opt);
    }

    sel.onchange = () => {
      if (sel.value) {
        state.pitching[inning] = parseInt(sel.value, 10);
      } else {
        delete state.pitching[inning];
      }
      saveState();
      renderAll();
    };

    card.appendChild(label);
    card.appendChild(sel);
    gridEl.appendChild(card);
  }

  // ── Pitcher summary (only if any assignments exist)
  const pitcherInnings = {};
  for (let i = 1; i <= MAX_INNINGS; i++) {
    const pid = state.pitching[i];
    if (!pid) continue;
    if (!pitcherInnings[pid]) pitcherInnings[pid] = [];
    pitcherInnings[pid].push(i);
  }

  if (!Object.keys(pitcherInnings).length) {
    summaryEl.style.display = 'none';
    return;
  }
  summaryEl.style.display = '';

  const titleEl = document.createElement('div');
  titleEl.className = 'summary-title';
  titleEl.textContent = 'Pitcher Summary';
  summaryEl.appendChild(titleEl);

  for (const [pidStr, innings] of Object.entries(pitcherInnings)) {
    const pid    = parseInt(pidStr, 10);
    const player = getPlayer(pid);
    if (!player) continue;

    const count = innings.length;
    const over  = count > MAX_PITCH_INNINGS;

    const row = document.createElement('div');
    row.className = 'pitcher-row' + (over ? ' over-limit' : '');

    const nameSpan = document.createElement('span');
    nameSpan.className = 'pitcher-name';
    nameSpan.textContent = player.name + (player.number ? ` #${player.number}` : '');

    const inningsSpan = document.createElement('span');
    inningsSpan.className = 'innings-list';
    inningsSpan.textContent = `Inn. ${innings.join(', ')}`;

    const barWrap = document.createElement('div');
    barWrap.className = 'innings-bar-wrap';
    const barFill = document.createElement('div');
    barFill.className = 'innings-bar-fill' + (over ? ' over' : '');
    barFill.style.width = `${Math.min(count / MAX_PITCH_INNINGS * 100, 100)}%`;
    barWrap.appendChild(barFill);

    const countSpan = document.createElement('span');
    countSpan.className = 'innings-count'
      + (over ? ' over' : count === MAX_PITCH_INNINGS ? ' full' : '');
    countSpan.textContent = `${count}/${MAX_PITCH_INNINGS}` + (over ? ' ⚠' : '');

    row.appendChild(nameSpan);
    row.appendChild(inningsSpan);
    row.appendChild(barWrap);
    row.appendChild(countSpan);
    summaryEl.appendChild(row);
  }
}

function autoFillPitching() {
  state.pitching = {};
  // Prefer batting lineup order; fall back to roster order
  const candidates = state.lineup.length
    ? state.lineup.map(id => getPlayer(id)).filter(Boolean)
    : [...state.players];
  if (!candidates.length) return;

  let pitcherIndex    = 0;
  let inningsAssigned = 0;

  for (let inning = 1; inning <= MAX_INNINGS; inning++) {
    if (inningsAssigned >= MAX_PITCH_INNINGS) {
      pitcherIndex    = (pitcherIndex + 1) % candidates.length;
      inningsAssigned = 0;
    }
    state.pitching[inning] = candidates[pitcherIndex].id;
    inningsAssigned++;
  }

  saveState();
  renderAll();
}

// ─────────────────────────────────── Print ──
function buildPrintView() {
  const tbody = document.getElementById('print-body');
  const benchList = document.getElementById('print-bench-list');
  tbody.innerHTML = '';
  benchList.innerHTML = '';

  state.lineup.forEach((pid, idx) => {
    const player = getPlayer(pid);
    if (!player) return;
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${idx + 1}</td>
      <td>${player.number ? '#' + player.number : ''}</td>
      <td>${player.name}</td>
      <td>${state.positions[pid] || ''}</td>`;
    tbody.appendChild(tr);
  });

  const bench = state.players.filter(p => !inLineup(p.id));
  if (bench.length) {
    for (const p of bench) {
      const li = document.createElement('li');
      li.textContent = (p.number ? `#${p.number} ` : '') + p.name;
      benchList.appendChild(li);
    }
    document.getElementById('print-bench').style.display = '';
  } else {
    document.getElementById('print-bench').style.display = 'none';
  }

  // Pitching schedule
  const pitchBody = document.getElementById('print-pitching-body');
  pitchBody.innerHTML = '';
  let hasPitching = false;
  for (let inning = 1; inning <= MAX_INNINGS; inning++) {
    const pid    = state.pitching[inning];
    const player = pid ? getPlayer(pid) : null;
    const tr     = document.createElement('tr');
    tr.innerHTML = `<td>${inning}</td>
      <td>${player ? player.name : '—'}</td>
      <td>${player && player.number ? '#' + player.number : ''}</td>`;
    pitchBody.appendChild(tr);
    if (player) hasPitching = true;
  }
  document.getElementById('print-pitching').style.display = hasPitching ? '' : 'none';
}

// ─────────────────────────────────── Render All ──
function renderAll() {
  renderRoster();
  renderLineup();
  renderPositions();
  renderPitching();
  buildPrintView();
}

// ─────────────────────────────────── Event Bindings ──
document.getElementById('add-player-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const nameInput   = document.getElementById('input-name');
  const numberInput = document.getElementById('input-number');
  const name = nameInput.value.trim();
  if (!name) return;
  addPlayer(name, numberInput.value);
  nameInput.value   = '';
  numberInput.value = '';
  nameInput.focus();
});

document.getElementById('btn-print').addEventListener('click', () => {
  buildPrintView();
  window.print();
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (!confirm('Reset everything? This will clear all players and the lineup.')) return;
  state  = { players: [], lineup: [], positions: {}, pitching: {} };
  nextId = 1;
  saveState();
  renderAll();
});

document.getElementById('btn-autofill').addEventListener('click', () => {
  const hasAssignments = Object.keys(state.pitching).length > 0;
  if (hasAssignments && !confirm('Replace current pitching assignments with auto-fill?')) return;
  autoFillPitching();
});

// ─────────────────────────────────── Init ──
loadState();
renderAll();
