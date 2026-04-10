/* draw.js — Canvas rendering for NFA and DFA state diagrams */

const COLORS = {
  bg:       '#12141a',
  border:   '#2a2d38',
  text:     '#e8eaf0',
  text2:    '#8b8fa8',
  normal:   { fill: '#1a1d26', stroke: '#3a3d4e', text: '#e8eaf0' },
  start:    { fill: '#1a1730', stroke: '#7c6af7', text: '#a594ff' },
  accept:   { fill: '#0d2218', stroke: '#22c97a', text: '#4deda4' },
  startAcc: { fill: '#0d1e1a', stroke: '#22c97a', text: '#4deda4', ring: '#7c6af7' },
  dead:     { fill: '#200e0e', stroke: '#f05050', text: '#f08080' },
  edge:     '#4a4d5e',
  edgeLabel:'#8b8fa8',
  accent:   '#7c6af7',
  heroEdge: '#7c6af7'
};

const R = 28; // state circle radius

/* ── Layout helpers ───────────────────────────────────────────────── */
function layoutCircle(n, cx, cy, r) {
  const positions = [];
  for (let i = 0; i < n; i++) {
    const angle = (2 * Math.PI * i / n) - Math.PI / 2;
    positions.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
  }
  return positions;
}

function layoutStates(states, W, H) {
  const n = states.length;
  if (n === 0) return {};
  const positions = {};
  if (n === 1) {
    positions[states[0]] = { x: W / 2, y: H / 2 };
  } else if (n === 2) {
    positions[states[0]] = { x: W * 0.3, y: H / 2 };
    positions[states[1]] = { x: W * 0.7, y: H / 2 };
  } else if (n <= 6) {
    const r = Math.min(W, H) * 0.32;
    const pts = layoutCircle(n, W / 2, H / 2, r);
    states.forEach((s, i) => positions[s] = pts[i]);
  } else {
    // two rows
    const half = Math.ceil(n / 2);
    const rowH = H * 0.35;
    for (let i = 0; i < n; i++) {
      const row = i < half ? 0 : 1;
      const rowN = row === 0 ? half : n - half;
      const col  = i < half ? i : i - half;
      const xStart = (W - (rowN - 1) * (W / (rowN + 1))) / 2;
      positions[states[i]] = {
        x: xStart + col * (W / (rowN + 1)),
        y: H * 0.25 + row * rowH
      };
    }
  }
  return positions;
}

function layoutDFAStates(dfaStates, nameMap, W, H) {
  const keys = Object.keys(dfaStates);
  // Use nameMap to get DFA state names for layout
  const names = keys.map(k => nameMap[k]);
  const n = keys.length;
  const positions = {};
  if (n === 0) return positions;

  if (n === 1) {
    positions[keys[0]] = { x: W / 2, y: H / 2 };
  } else if (n <= 5) {
    const r = Math.min(W, H) * 0.30;
    const pts = layoutCircle(n, W / 2, H / 2, r);
    keys.forEach((k, i) => positions[k] = pts[i]);
  } else {
    // grid layout
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const cellW = (W - 60) / cols;
    const cellH = (H - 60) / rows;
    keys.forEach((k, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      positions[k] = {
        x: 30 + col * cellW + cellW / 2,
        y: 30 + row * cellH + cellH / 2
      };
    });
  }
  return positions;
}

/* ── Arrow drawing ────────────────────────────────────────────────── */
function drawArrow(ctx, x1, y1, x2, y2, label, color, isSelf) {
  ctx.save();
  ctx.strokeStyle = color || COLORS.edge;
  ctx.fillStyle   = color || COLORS.edge;
  ctx.lineWidth   = 1.2;

  if (isSelf) {
    // Self-loop: arc above the node
    const loopR = 18;
    const offX  = 0, offY = -R - loopR * 0.8;
    const lx = x1 + offX, ly = y1 + offY;
    ctx.beginPath();
    ctx.arc(lx, ly - loopR * 0.5, loopR, Math.PI * 0.2, Math.PI * 2.8);
    ctx.stroke();
    // arrowhead
    const ax = x1 + 10, ay = y1 - R + 2;
    drawArrowHead(ctx, ax - 6, ay - 4, ax, ay, color);
    // label
    if (label) {
      ctx.fillStyle = COLORS.edgeLabel;
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, lx, ly - loopR * 2.2);
    }
    ctx.restore(); return;
  }

  const dx = x2 - x1, dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const ux = dx / dist, uy = dy / dist;

  // Start/end offset by circle radius
  const sx = x1 + ux * (R + 2);
  const sy = y1 + uy * (R + 2);
  const ex = x2 - ux * (R + 2);
  const ey = y2 - uy * (R + 2);

  // Slight curve
  const mx = (sx + ex) / 2 - uy * 22;
  const my = (sy + ey) / 2 + ux * 22;

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(mx, my, ex, ey);
  ctx.stroke();

  // Arrowhead
  const tang = { x: ex - mx, y: ey - my };
  const tl = Math.sqrt(tang.x * tang.x + tang.y * tang.y);
  drawArrowHead(ctx, ex - (tang.x / tl) * 10, ey - (tang.y / tl) * 10, ex, ey, color);

  // Label
  if (label) {
    ctx.fillStyle = COLORS.edgeLabel;
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lx = (sx + ex) / 2 - uy * 30;
    const ly = (sy + ey) / 2 + ux * 30;
    // small bg
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(18,20,26,0.85)';
    ctx.fillRect(lx - tw / 2 - 3, ly - 7, tw + 6, 14);
    ctx.fillStyle = COLORS.edgeLabel;
    ctx.fillText(label, lx, ly);
  }
  ctx.restore();
}

function drawArrowHead(ctx, fromX, fromY, toX, toY, color) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const len = 9;
  ctx.save();
  ctx.fillStyle = color || COLORS.edge;
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - len * Math.cos(angle - 0.4), toY - len * Math.sin(angle - 0.4));
  ctx.lineTo(toX - len * Math.cos(angle + 0.4), toY - len * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ── State circle ─────────────────────────────────────────────────── */
function drawState(ctx, x, y, label, style, isStart, isDouble) {
  ctx.save();
  // Outer ring for double (accept)
  if (isDouble) {
    ctx.beginPath();
    ctx.arc(x, y, R + 5, 0, Math.PI * 2);
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Start arrow
  if (isStart) {
    ctx.beginPath();
    ctx.moveTo(x - R - 22, y);
    ctx.lineTo(x - R - 2, y);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawArrowHead(ctx, x - R - 12, y, x - R - 2, y, COLORS.accent);
  }
  // Circle
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fillStyle = style.fill;
  ctx.fill();
  ctx.strokeStyle = style.stroke;
  ctx.lineWidth = style === COLORS.normal ? 1 : 1.5;
  ctx.stroke();
  // Label
  ctx.fillStyle = style.text;
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y);
  ctx.restore();
}

/* ── Group multiple labels on same edge ───────────────────────────── */
function groupEdges(transitions) {
  const map = {};
  for (const [from, sym, to] of transitions) {
    const key = from + '→' + to;
    if (!map[key]) map[key] = { from, to, syms: [] };
    map[key].syms.push(sym);
  }
  return Object.values(map);
}

/* ── Draw NFA ─────────────────────────────────────────────────────── */
function drawNFA(canvas, nfa) {
  if (!nfa) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  const pos = layoutStates(nfa.states, W, H);
  const { states, accept, start, trans } = nfa;

  // Collect transitions as [from, sym, to]
  const edges = [];
  for (const [key, targets] of Object.entries(trans)) {
    const [from, sym] = key.split('|');
    for (const to of targets) edges.push([from, sym, to]);
  }
  const grouped = groupEdges(edges);

  // Draw edges
  for (const { from, to, syms } of grouped) {
    const p1 = pos[from], p2 = pos[to];
    if (!p1 || !p2) continue;
    drawArrow(ctx, p1.x, p1.y, p2.x, p2.y, syms.join(','), COLORS.edge, from === to);
  }

  // Draw states
  for (const s of states) {
    const p = pos[s];
    if (!p) continue;
    const isAcc   = accept.includes(s);
    const isStart = s === start;
    let style;
    if (isAcc && isStart) style = COLORS.startAcc;
    else if (isAcc)       style = COLORS.accept;
    else if (isStart)     style = COLORS.start;
    else                  style = COLORS.normal;
    drawState(ctx, p.x, p.y, s, style, isStart, isAcc);
  }
}

/* ── Draw DFA ─────────────────────────────────────────────────────── */
function drawDFA(canvas, dfa, highlightFromKey) {
  if (!dfa) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  const { dfaStates, dfaTrans, nameMap, startKey, acceptKeys } = dfa;
  const keys = Object.keys(dfaStates);
  if (!keys.length) return;

  const pos = layoutDFAStates(dfaStates, nameMap, W, H);

  // Group DFA edges
  const edges = [];
  for (const [key, toKey] of Object.entries(dfaTrans)) {
    const [fromKey, sym] = key.split('|');
    edges.push([fromKey, sym, toKey]);
  }
  const grouped = groupEdges(edges.map(([f, s, t]) => [f, s, t]));

  // Draw edges
  for (const { from, to, syms } of grouped) {
    const p1 = pos[from], p2 = pos[to];
    if (!p1 || !p2) continue;
    const isHighlight = highlightFromKey && (from === highlightFromKey || to === highlightFromKey);
    drawArrow(ctx, p1.x, p1.y, p2.x, p2.y, syms.join(','),
      isHighlight ? COLORS.accent : COLORS.edge, from === to);
  }

  // Draw states
  for (const k of keys) {
    const p = pos[k];
    if (!p) continue;
    const isAcc   = acceptKeys.includes(k);
    const isStart = k === startKey;
    const isDead  = dfaStates[k].length === 0;
    const label   = nameMap[k];
    let style;
    if (isDead)               style = COLORS.dead;
    else if (isAcc && isStart)style = COLORS.startAcc;
    else if (isAcc)           style = COLORS.accept;
    else if (isStart)         style = COLORS.start;
    else                      style = COLORS.normal;
    const isHL = highlightFromKey === k;
    if (isHL) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, R + 8, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    drawState(ctx, p.x, p.y, label, style, isStart, isAcc);
  }
}

/* ── Hero decorative canvas ───────────────────────────────────────── */
function drawHero(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // NFA states
  const nfaPos = [
    { x: 80,  y: 160 },
    { x: 200, y: 80  },
    { x: 200, y: 240 },
    { x: 310, y: 160 }
  ];
  // DFA states
  const dfaPos = [
    { x: 340, y: 90  },
    { x: 340, y: 230 },
    { x: 390, y: 160 },
  ];

  // Draw NFA edges
  const nfaEdges = [[0,1,'a'],[0,2,'b'],[1,3,'a'],[2,3,'b'],[1,1,'a']];
  for (const [fi,ti,lbl] of nfaEdges) {
    const p1 = nfaPos[fi], p2 = nfaPos[ti];
    drawArrow(ctx, p1.x, p1.y, p2.x, p2.y, lbl, '#3a3d5e', fi===ti);
  }

  // Conversion funnel lines
  ctx.save();
  ctx.strokeStyle = '#7c6af7';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  ctx.globalAlpha = 0.4;
  for (const n of nfaPos.slice(1, 3)) {
    ctx.beginPath();
    ctx.moveTo(n.x, n.y);
    ctx.lineTo(dfaPos[2].x - 10, dfaPos[2].y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.restore();

  // Label: subset
  ctx.save();
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#534AB7';
  ctx.textAlign = 'center';
  ctx.fillText('{q1,q2}', dfaPos[2].x + 30, dfaPos[2].y - 14);
  ctx.restore();

  // Draw DFA edges
  const dfaEdges = [[0,2,'a'],[1,2,'b']];
  for (const [fi,ti,lbl] of dfaEdges) {
    const p1 = dfaPos[fi], p2 = dfaPos[ti];
    drawArrow(ctx, p1.x, p1.y, p2.x, p2.y, lbl, '#22c97a', false);
  }

  // NFA states (draw)
  const nfaLabels = ['q0','q1','q2','q3'];
  const nfaStyles = [COLORS.start, COLORS.normal, COLORS.normal, COLORS.accept];
  for (let i = 0; i < nfaPos.length; i++) {
    drawState(ctx, nfaPos[i].x, nfaPos[i].y, nfaLabels[i], nfaStyles[i], i===0, i===3);
  }

  // Arrow between NFA and DFA
  ctx.save();
  ctx.strokeStyle = '#7c6af7';
  ctx.fillStyle   = '#7c6af7';
  ctx.lineWidth   = 2;
  ctx.beginPath();
  ctx.moveTo(320, 155);
  ctx.lineTo(326, 155);
  ctx.stroke();
  drawArrowHead(ctx, 321, 155, 328, 155, '#7c6af7');
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7c6af7';
  ctx.textAlign = 'center';
  ctx.fillText('Subset', 320, 140);
  ctx.fillText('Construction', 320, 153);
  ctx.restore();

  // DFA states
  const dfaLabels = ['A','B','C'];
  const dfaStylesList = [COLORS.start, COLORS.normal, COLORS.accept];
  for (let i = 0; i < dfaPos.length; i++) {
    drawState(ctx, dfaPos[i].x, dfaPos[i].y, dfaLabels[i], dfaStylesList[i], i===0, i===2);
  }
}
