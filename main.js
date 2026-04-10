/* main.js — UI controller: examples, convert, steps, simulate */

/* ── Init ─────────────────────────────────────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
  loadExample(0);
  const heroCanvas = document.getElementById('hero-canvas');
  if (heroCanvas) drawHero(heroCanvas);
  resizeCanvases();
  window.addEventListener('resize', resizeCanvases);
});

function resizeCanvases() {
  ['cnfa', 'cdfa'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const w = el.parentElement.clientWidth;
    if (w > 0 && el.width !== w) {
      el.width  = w;
      el.height = Math.round(w * 0.55);
    }
  });
  if (NFA) drawNFA(document.getElementById('cnfa'), NFA);
  if (DFA) drawDFA(document.getElementById('cdfa'), DFA, null);
}

/* ── Load example ────────────────────────────────────────────────── */
function loadExample(i) {
  document.querySelectorAll('.ex-btn').forEach((b, j) =>
    b.classList.toggle('active', i === j));
  const e = EXAMPLES[i];
  document.getElementById('f-states').value = e.states;
  document.getElementById('f-alpha').value  = e.alpha;
  document.getElementById('f-start').value  = e.start;
  document.getElementById('f-accept').value = e.accept;
  document.getElementById('f-trans').value  = e.trans;
  document.getElementById('err-msg').textContent = '';
}

/* ── Convert ─────────────────────────────────────────────────────── */
function doConvert() {
  document.getElementById('err-msg').textContent = '';
  try {
    NFA   = parseInput();
    DFA   = subsetConstruct(NFA);
    STEPS = DFA.steps;
    stepIdx = 0;

    // Show sections
    ['graph-section', 'steps-section', 'sim-section'].forEach(id => {
      const el = document.getElementById(id);
      el.style.display = 'block';
    });

    // Resize canvases now visible
    resizeCanvases();

    // Update info badges
    document.getElementById('nfa-info').textContent =
      `${NFA.states.length} states · ${Object.keys(NFA.trans).length} transitions`;
    document.getElementById('dfa-info').textContent =
      `${Object.keys(DFA.dfaStates).length} states · ${Object.keys(DFA.dfaTrans).length} transitions`;

    // Draw
    drawNFA(document.getElementById('cnfa'), NFA);
    drawDFA(document.getElementById('cdfa'), DFA, null);

    // Build table
    buildTable(DFA);
    buildMapping(DFA);

    // Init steps
    renderStep(0);

    // Scroll to graphs
    document.getElementById('graph-section').scrollIntoView({ behavior: 'smooth', block: 'start' });

  } catch (e) {
    document.getElementById('err-msg').textContent = e.message;
  }
}

/* ── Steps ───────────────────────────────────────────────────────── */
function renderStep(idx) {
  stepIdx = Math.max(0, Math.min(STEPS.length - 1, idx));
  const step = STEPS[stepIdx];

  document.getElementById('step-desc').textContent = step.desc;
  document.getElementById('step-ctr').textContent =
    `Step ${stepIdx + 1} / ${STEPS.length}`;

  const pct = STEPS.length > 1 ? (stepIdx / (STEPS.length - 1)) * 100 : 100;
  document.getElementById('step-fill').style.width = pct + '%';

  document.getElementById('btn-first').disabled = stepIdx === 0;
  document.getElementById('btn-prev').disabled  = stepIdx === 0;
  document.getElementById('btn-next').disabled  = stepIdx === STEPS.length - 1;
  document.getElementById('btn-last').disabled  = stepIdx === STEPS.length - 1;

  // Highlight the current "from" row in table
  const highlightKey = step.fromKey || step.key;
  highlightTableRow(highlightKey, DFA);

  // Redraw DFA with highlight
  drawDFA(document.getElementById('cdfa'), DFA, highlightKey);
}

function goStep(idx) { renderStep(idx); }
function goPrev()    { renderStep(stepIdx - 1); }
function goNext()    { renderStep(stepIdx + 1); }

/* ── Table ───────────────────────────────────────────────────────── */
function buildTable(dfa) {
  const { dfaStates, dfaTrans, nameMap, startKey, acceptKeys, alpha } = dfa;
  const keys = Object.keys(dfaStates);
  const thead = document.getElementById('dfa-thead');
  const tbody = document.getElementById('dfa-tbody');
  thead.innerHTML = '';
  tbody.innerHTML = '';

  // Header
  const hRow = document.createElement('tr');
  const hMeta = document.createElement('th');
  hMeta.textContent = '';
  hRow.appendChild(hMeta);
  const hName = document.createElement('th');
  hName.textContent = 'DFA state';
  hRow.appendChild(hName);
  const hNFA = document.createElement('th');
  hNFA.textContent = 'NFA states';
  hRow.appendChild(hNFA);
  for (const sym of alpha) {
    const th = document.createElement('th');
    th.textContent = `δ( , ${sym})`;
    hRow.appendChild(th);
  }
  thead.appendChild(hRow);

  // Rows
  for (const k of keys) {
    const row = document.createElement('tr');
    row.dataset.key = k;

    // markers
    const tdMeta = document.createElement('td');
    const isStart  = k === startKey;
    const isAccept = acceptKeys.includes(k);
    const isDead   = dfaStates[k].length === 0;
    let markers = '';
    if (isStart)  markers += '→ ';
    if (isAccept) markers += '* ';
    tdMeta.textContent = markers.trim();
    tdMeta.className = isStart ? 'is-start' : isAccept ? 'is-accept' : '';
    row.appendChild(tdMeta);

    const tdName = document.createElement('td');
    tdName.textContent = nameMap[k];
    tdName.className = 'state-name' + (isDead ? ' is-dead' : '');
    row.appendChild(tdName);

    const tdNFA = document.createElement('td');
    tdNFA.textContent = dfaStates[k].length ? `{${dfaStates[k].join(', ')}}` : '∅';
    tdNFA.style.color = 'var(--text2)';
    tdNFA.style.fontSize = '12px';
    row.appendChild(tdNFA);

    for (const sym of alpha) {
      const toKey = dfaTrans[k + '|' + sym];
      const td = document.createElement('td');
      td.textContent = toKey ? nameMap[toKey] || '∅' : '—';
      if (!toKey || dfaStates[toKey]?.length === 0) td.className = 'is-dead';
      row.appendChild(td);
    }
    tbody.appendChild(row);
  }
}

function highlightTableRow(key, dfa) {
  if (!dfa) return;
  document.querySelectorAll('#dfa-tbody tr').forEach(row => {
    row.classList.toggle('row-highlight', row.dataset.key === key);
  });
}

/* ── Mapping box ─────────────────────────────────────────────────── */
function buildMapping(dfa) {
  const { dfaStates, nameMap } = dfa;
  const box = document.getElementById('mapping-box');
  let html = '<div class="mapping-title">STATE MAPPING — DFA name → NFA subset</div><div class="mapping-items">';
  for (const [k, nfaSet] of Object.entries(dfaStates)) {
    const nfaStr = nfaSet.length ? `{${nfaSet.join(', ')}}` : '∅';
    html += `<div class="mapping-item">
      <span class="mapping-dfa">${nameMap[k]}</span>
      <span class="mapping-arrow">=</span>
      <span class="mapping-nfa">${nfaStr}</span>
    </div>`;
  }
  html += '</div>';
  box.innerHTML = html;
}

/* ── Simulator ───────────────────────────────────────────────────── */
function doSim() {
  if (!DFA) return;
  const input = document.getElementById('sim-in').value;
  const { accepted, trace, error } = simulateDFA(input, DFA);

  const traceEl = document.getElementById('sim-trace');
  const outEl   = document.getElementById('sim-out');

  if (error) {
    traceEl.innerHTML = '';
    outEl.className = 'sim-out reject';
    outEl.style.display = 'block';
    outEl.textContent = `Error: ${error}`;
    return;
  }

  // Render trace
  let traceHTML = '';
  for (let i = 0; i < trace.length; i++) {
    const t = trace[i];
    const isFinal = i === trace.length - 1;
    traceHTML += `<span class="trace-state ${isFinal ? 'current' : ''}">${t.name || t.state}</span>`;
    if (i < trace.length - 1) {
      traceHTML += `<span class="trace-sym">${trace[i + 1].sym}</span>`;
      traceHTML += `<span class="trace-arrow">→</span>`;
    }
  }
  traceEl.innerHTML = traceHTML;

  outEl.className = 'sim-out ' + (accepted ? 'accept' : 'reject');
  outEl.style.display = 'block';
  outEl.textContent = accepted
    ? `"${input}" is ACCEPTED — the final state ${trace[trace.length - 1].name} is an accept state.`
    : `"${input}" is REJECTED — the final state ${trace[trace.length - 1].name} is not an accept state.`;
}
