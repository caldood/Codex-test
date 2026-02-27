'use strict';

// ─────────────────────────────────── Constants ──
const POSITIONS = ['P','C','1B','2B','3B','SS','LF','CF','RF','DH','Bench'];
const MAX_LINEUP = 9;
const STORAGE_KEY = 'll_lineup_v1';

// ─────────────────────────────────── State ──
let state = {
  players: [],   // { id, name, number }
  lineup:  [],   // player ids in batting order
  positions: {}, // { playerId: positionString }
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
  } catch (_) { /* ignore corrupt data */ }
}

// ─────────────────────────────────── Helpers ──
function getPlayer(id) { return state.players.find(p => p.id === id); }
function inLineup(id)  { return state.lineup.includes(id); }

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
let dragSrcIndex = null;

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
}

// ─────────────────────────────────── Render All ──
function renderAll() {
  renderRoster();
  renderLineup();
  renderPositions();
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
  state  = { players: [], lineup: [], positions: {} };
  nextId = 1;
  saveState();
  renderAll();
});

// ─────────────────────────────────── Init ──
loadState();
renderAll();
