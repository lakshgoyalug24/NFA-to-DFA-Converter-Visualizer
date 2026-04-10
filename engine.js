/* engine.js — NFA parsing, ε-closure, subset construction */

const EXAMPLES = [
  {
    states: 'q0, q1, q2',
    alpha:  'a, b',
    start:  'q0',
    accept: 'q2',
    trans:  'q0,a,q0; q0,b,q0; q0,a,q1; q1,b,q2',
    desc:   'Strings over {a,b} ending with "ab"'
  },
  {
    states: 'q0, q1, q2',
    alpha:  'a, b',
    start:  'q0',
    accept: 'q2',
    trans:  'q0,b,q0; q0,a,q1; q1,a,q2; q1,b,q0; q2,a,q2; q2,b,q2',
    desc:   'Strings over {a,b} containing "aa"'
  },
  {
    states: 'q0, q1',
    alpha:  'a, b',
    start:  'q0',
    accept: 'q1',
    trans:  'q0,a,q1; q1,a,q1; q1,b,q1',
    desc:   'Strings over {a,b} starting with "a"'
  },
  {
    states: 'q0, q1, q2',
    alpha:  'a, b',
    start:  'q0',
    accept: 'q1, q2',
    trans:  'q0,ε,q1; q0,ε,q2; q1,a,q1; q2,b,q2',
    desc:   'ε-NFA: strings that are "a"+ or "b"+'
  },
  {
  states: 'q0,q1,q2',
  alpha:  'a,b',
  start:  'q0',
  accept: 'q0',
  trans:  'q0,a,q1; q1,a,q0; q0,b,q2; q2,b,q0',
  desc:   'Even number of a\'s and even number of b\'s'
},
{
  states: 'q0,q1,q2,q3',
  alpha:  'a,b',
  start:  'q0',
  accept: 'q3',
  trans:  'q0,a,q0; q0,b,q0; q0,a,q1; q1,b,q2; q2,b,q3',
  desc:   'Strings where 3rd symbol from end is a'
},
{
  states: 'q0,q1,q2',
  alpha:  'a,b',
  start:  'q0',
  accept: 'q0',
  trans:  'q0,a,q1; q1,a,q2; q2,a,q0; q0,b,q0; q1,b,q1; q2,b,q2',
  desc:   'Number of a\'s is divisible by 3'
}
];

let NFA = null, DFA = null, STEPS = [], stepIdx = 0;

/* ── Parsing ───────────────────────────────────────────────────────── */
function parseInput() {
  const get = id => document.getElementById(id).value;
  const states  = get('f-states').split(',').map(s => s.trim()).filter(Boolean);
  const alpha   = get('f-alpha').split(',').map(s => s.trim()).filter(Boolean);
  const start   = get('f-start').trim();
  const accept  = get('f-accept').split(',').map(s => s.trim()).filter(Boolean);
  const transRaw = get('f-trans').split(';').map(s => s.trim()).filter(Boolean);

  if (!states.length)   throw new Error('States cannot be empty.');
  if (!alpha.length)    throw new Error('Alphabet cannot be empty.');
  if (!start)           throw new Error('Start state is required.');
  if (!states.includes(start)) throw new Error(`Start state "${start}" is not listed in states.`);
  for (const a of accept)
    if (!states.includes(a)) throw new Error(`Accept state "${a}" is not listed in states.`);

  const trans = {};
  for (const t of transRaw) {
    const parts = t.split(',').map(x => x.trim());
    if (parts.length !== 3) throw new Error(`Bad transition format: "${t}" — use from,symbol,to`);
    const [from, sym, to] = parts;
    if (!states.includes(from)) throw new Error(`Unknown state "${from}" in transition.`);
    if (!states.includes(to))   throw new Error(`Unknown state "${to}" in transition.`);
    if (sym !== 'ε' && !alpha.includes(sym))
      throw new Error(`Symbol "${sym}" not in alphabet.`);
    const key = from + '|' + sym;
    if (!trans[key]) trans[key] = [];
    if (!trans[key].includes(to)) trans[key].push(to);
  }
  return { states, alpha, start, accept, trans };
}

/* ── ε-closure ─────────────────────────────────────────────────────── */
function epsClosure(stateSet, trans) {
  const stack = [...stateSet];
  const visited = new Set(stateSet);
  while (stack.length) {
    const s = stack.pop();
    for (const nxt of (trans[s + '|ε'] || [])) {
      if (!visited.has(nxt)) { visited.add(nxt); stack.push(nxt); }
    }
  }
  return [...visited].sort();
}

/* ── Move function ─────────────────────────────────────────────────── */
function move(stateSet, sym, trans) {
  const result = new Set();
  for (const s of stateSet)
    for (const n of (trans[s + '|' + sym] || []))
      result.add(n);
  return [...result].sort();
}

/* ── Set key ───────────────────────────────────────────────────────── */
function setKey(arr) {
  return arr.length ? arr.slice().sort().join(',') : '∅';
}

/* ── State name from index ─────────────────────────────────────────── */
function stateName(idx) {
  if (idx === 0) return 'A';
  const letters = 'BCDEFGHIJKLMNOPQRSTUVWXYZ';
  return idx < letters.length + 1 ? letters[idx - 1] : 'S' + idx;
}

/* ── Subset Construction ───────────────────────────────────────────── */
function subsetConstruct(nfa) {
  const { alpha, start, accept, trans } = nfa;
  const startSet  = epsClosure([start], trans);
  const startKey  = setKey(startSet);

  const dfaStates   = {};   // key → array of NFA states
  const dfaTrans    = {};   // "fromKey|sym" → toKey
  const nameMap     = {};   // key → DFA state name (A, B, C...)
  const steps       = [];

  let nameIdx = 0;
  dfaStates[startKey] = startSet;
  nameMap[startKey]   = stateName(nameIdx++);

  const queue   = [startSet];
  const visited = new Set();

  steps.push({
    type: 'init',
    set:  startSet,
    key:  startKey,
    name: nameMap[startKey],
    desc: `Initial DFA state ${nameMap[startKey]} = ε-closure({${start}}) = {${startSet.join(', ')}}`
  });

  while (queue.length) {
    const cur    = queue.shift();
    const curKey = setKey(cur);
    if (visited.has(curKey)) continue;
    visited.add(curKey);

    for (const sym of alpha) {
      const moved  = move(cur, sym, trans);
      const closed = epsClosure(moved, trans);
      const toKey  = setKey(closed);

      dfaTrans[curKey + '|' + sym] = toKey;

      const isNew = !dfaStates[toKey];
      if (isNew) {
        dfaStates[toKey] = closed;
        nameMap[toKey]   = closed.length ? stateName(nameIdx++) : '∅';
        queue.push(closed);
      }

      const movedStr  = moved.length  ? `{${moved.join(', ')}}` : '∅';
      const closedStr = closed.length ? `{${closed.join(', ')}}` : '∅';
      steps.push({
        type:    'transition',
        fromKey: curKey, fromName: nameMap[curKey], from: cur,
        sym,
        toKey,   toName: nameMap[toKey], to: closed,
        moved,   isNew,
        desc:    `δ(${nameMap[curKey]}, ${sym}): move({${cur.join(', ')}}, ${sym}) = ${movedStr} → ε-closure = ${closedStr} → DFA state ${nameMap[toKey]}`
      });
    }
  }

  // Compute accept keys
  const acceptKeys = Object.keys(dfaStates).filter(k =>
    dfaStates[k].some(s => accept.includes(s))
  );

  return {
    dfaStates, dfaTrans, nameMap,
    startKey, acceptKeys, steps, alpha
  };
}

/* ── DFA Simulation ────────────────────────────────────────────────── */
function simulateDFA(input, dfa) {
  const { dfaTrans, startKey, acceptKeys } = dfa;
  let current = startKey;
  const trace = [{ state: current, name: dfa.nameMap[current], sym: null }];

  for (const sym of input) {
    const key   = current + '|' + sym;
    const next  = dfaTrans[key];
    if (next === undefined) {
      // symbol not in alphabet
      return { accepted: false, trace, error: `Symbol "${sym}" not in alphabet` };
    }
    current = next;
    trace.push({ state: current, name: dfa.nameMap[current], sym });
  }

  const accepted = acceptKeys.includes(current);
  return { accepted, trace, error: null };
}
