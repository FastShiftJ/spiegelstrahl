// Prüft alle Level und Tagesrätsel des ausgelieferten Spiels: node pruefen.mjs
// Liest Engine und Rätsel direkt aus index.html, prüft also genau das, was gespielt wird.
//  1. Lösbar: Die Tipps des Spiels werden als echte, erlaubte Züge ausgeführt, bis alles leuchtet.
//  2. Mindestzahl: Jede Stellung, die mit weniger Zügen überhaupt erreichbar sein könnte, wird
//     durchgerechnet, mit einer eigenen Lichtberechnung und ohne den eingebauten Löser.
//     Keine davon darf gelöst sein. Zusammen mit 1. ist die Zugzahl damit bewiesen.
//  3. Tipps ab zufällig verstellten Brettern führen ebenfalls zum Ziel (nur Level).
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const code = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E = new Function(code + '\nreturn { LEVELS, DAILY, parse, trace, solve, solved, apply, canPut, encode, decode, two, starsFor };')();

// Eigene Lichtberechnung direkt auf den Kartenzeichen. obj[c]: 0 leer, 1 "/", 2 "\", 3 halb "/", 4 halb "\", 5 Schiebewand
function lamp(map) {
  const w = map[0].length, h = map.length, N = w * h, s = map.join(''), W = w + 2, M = W * (h + 2);
  const kind = new Uint8Array(M).fill(1), pos = c => (c / w + 1 | 0) * W + c % w + 1, mate = new Int32Array(M), obj = new Uint8Array(M), arg = new Uint8Array(M);
  const go = [1, W, -1, -W], src = []; let need = 0;               // Rand und Wand: 1
  for (let c = 0; c < N; c++) {
    const p = pos(c), ch = s[c]; kind[p] = 0;
    if (ch === '#') kind[p] = 1;
    else if ('>v<^'.includes(ch)) { kind[p] = 1; src.push(p * 4 + '>v<^'.indexOf(ch)); }
    else if ('*123XY'.includes(ch)) { kind[p] = 2; arg[p] = need++; }
    else if (ch === 'P') kind[p] = 3;
    else if (ch === 'p' || ch === 'q') { kind[p] = 4; mate[p] = pos(s.indexOf(ch) === c ? s.lastIndexOf(ch) : s.indexOf(ch)); }
    else if (ch === 'x' || ch === 'y') { kind[p] = 5; arg[p] = ch === 'x' ? 1 : 2; }
  }
  const gems = [...s].filter(ch => '*123XY'.includes(ch)), want = gems.map(ch => ({ 1: 1, 2: 2, 3: 4 })[ch] || 0), opens = gems.map(ch => ch === 'X' ? 1 : ch === 'Y' ? 2 : 0);
  const all = 2 ** need - 1, mark = new Uint32Array(M * 32), stack = new Int32Array(4096); let run = 0;
  const wins = () => {
    let doors = 0, lit = 0;
    for (;;) {                                                      // Türen offen? Dann noch einmal von vorn
      run++; let top = 0, more = doors; for (const r of src) stack[top++] = r * 8 + 7;
      while (top) {
        const r = stack[--top], m = r & 7; let d = r >> 3 & 3, p = r >> 5;
        for (;;) {
          p += go[d]; const k = kind[p], o = obj[p];
          if (k === 1 || o === 5 || k === 5 && !(doors & arg[p])) break;
          const id = p * 32 + d * 8 + m; if (mark[id] === run) break; mark[id] = run;
          if (k === 2) { const g = arg[p]; if (!want[g] || want[g] === m) { lit |= 1 << g; more |= opens[g]; if (lit === all) return true; } }
          else if (k === 3) { if (m & 1) stack[top++] = p * 32 + (d + 3) % 4 * 8 + 1; if (m & 2) stack[top++] = p * 32 + d * 8 + 2; if (m & 4) stack[top++] = p * 32 + (d + 1) % 4 * 8 + 4; break; }
          else if (k === 4) p = mate[p];
          else if (o) { const t = o & 1 ? [3, 2, 1, 0][d] : [1, 0, 3, 2][d]; if (o > 2) stack[top++] = p * 32 + t * 8 + m; else d = t; }
        }
      }
      if (more === doors) return false; doors = more;
    }
  };
  return { obj, pos, wins };
}

// Alle Stellungen durchgehen, deren Abstand vom Start höchstens max Züge beträgt. Der Abstand
// zählt je Teil: verschoben = 1, gedreht = 1. Weniger echte Züge können nie genügen.
// Gleichartige lose Spiegel sind austauschbar, darum gilt für sie die billigste Zuordnung.
function search(map, items, rail, max) {
  const { obj, pos, wins } = lamp(map), s = map.join(''), N = s.length; let n = 0, hit = false;
  const floor = [...s].map((ch, c) => '.ABSTHV'.includes(ch) ? c : -1).filter(c => c >= 0);
  const fixed = items.filter(m => !m.loose), slides = items.filter(m => m.k === 2), groups = [0, 1].map(k => items.filter(m => m.loose && m.k === k));
  const val = (k, o) => k * 2 + o + 1;
  const pair = (list, goal) => {                                     // billigste Zuordnung
    let best = 99; const used = [];
    (function rec(k, cost) { if (cost >= best) return; if (k === goal.length) { best = cost; return; } for (let j = 0; j < list.length; j++) if (!used[j]) { used[j] = 1; rec(k + 1, cost + (list[j].c !== goal[k] >> 1 ? 1 : 0) + (list[j].o !== (goal[k] & 1) ? 1 : 0)); used[j] = 0; } })(0, 0);
    return best;
  };
  const flip = (i, left) => {
    if (hit) return;
    if (i === fixed.length) { n++; if (wins()) hit = true; return; }
    const m = fixed[i], p = pos(m.c); obj[p] = val(m.k, m.o); flip(i + 1, left);
    if (left > 0) { obj[p] = val(m.k, 1 - m.o); flip(i + 1, left - 1); }
  };
  const slide = (i, left) => {
    if (i === slides.length) return flip(0, left);
    for (const c of rail(slides[i])) { const l = left - (c !== slides[i].c ? 1 : 0), p = pos(c); if (l < 0 || obj[p]) continue; obj[p] = 5; slide(i + 1, l); obj[p] = 0; }
  };
  const group = (k, left) => {
    if (k === 2) return slide(0, left);
    const list = groups[k], goal = [];
    (function rec(from) {
      if (hit) return;
      if (goal.length === list.length) { const l = left - (list.length ? pair(list, goal) : 0); if (l >= 0) group(k + 1, l); return; }
      for (let f = from; f < floor.length; f++) { const p = pos(floor[f]); if (obj[p]) continue; for (let o = 0; o < 2; o++) { obj[p] = val(k, o); goal.push(floor[f] * 2 + o); rec(f + 1); goal.pop(); } obj[p] = 0; }
    })(0);
  };
  group(0, max);
  return { n, hit };
}

function run({ kind, i }) {
  const err = new Set(), need = (v, t) => v || err.add(t);
  const L = kind === 'level' ? E.LEVELS[i] : E.decode(E.DAILY[i]);
  if (!L) return { kind, i, err: ['Code ungültig'], n: 0 };
  const G = E.parse(L.map); let worst = 0, runs = 0, seed = 7 + i;
  need(L.map.every(r => r.length === G.w), 'Zeilen verschieden lang'); need(!E.solved(G, G.items), 'schon beim Start gelöst');
  const back = E.decode(E.encode(L.map, L.par)); need(back && back.map.join() === L.map.join() && back.par === L.par, 'Code hin und zurück');
  const hand = lamp(L.map), agree = items => { hand.obj.fill(0); for (const m of items) hand.obj[hand.pos(m.c)] = m.k === 2 ? 5 : m.k * 2 + m.o + 1; return hand.wins() === E.solved(G, items); };
  const follow = items => {
    let left = null; runs++;
    for (let k = 0; k < 25; k++) {
      need(agree(items), 'Lichtberechnungen widersprechen sich');
      if (E.solved(G, items)) return k;
      const t = performance.now(), r = E.solve(G, items); worst = Math.max(worst, performance.now() - t);
      if (!r || r.cut || !r.moves.length) { need(false, r?.cut ? 'Tipp zu aufwendig' : 'Tipp findet nichts'); return -1; }
      if (left !== null) need(r.cost <= left, 'Tipp bringt nicht näher ans Ziel');
      const mv = r.moves[0]; need(mv.turn ? G.items[mv.i].k < 2 : G.items[mv.i].loose && E.canPut(G, items, mv.i, mv.to), 'Tipp ist kein erlaubter Zug');
      items = E.apply(items, mv); left = r.cost - 1;
    }
    need(false, 'Tipps führen nicht zum Ziel'); return -1;
  };
  need(follow(G.items) === L.par, 'NICHT in par Zügen gelöst');
  const s = search(L.map, G.items, m => G.rail[G.items.indexOf(m)], L.par - 1); need(!s.hit, 'geht kürzer');
  if (kind === 'level') {
    const rnd = k => (seed = seed * 48271 % 2147483647) % k;
    for (let k = 0; k < 5; k++) {
      let it = G.items;
      for (let q = 0; q < 12; q++) { const j = rnd(it.length), c = rnd(G.N); if (it[j].loose && (it[j].k === 2 || rnd(2))) { if (E.canPut(G, it, j, c)) it = E.apply(it, { i: j, to: c }); } else it = E.apply(it, { i: j, turn: true }); }
      follow(it);
    }
    if (G.src.length > 1 && !err.size) { const end = E.solve(G, G.items).moves.reduce(E.apply, G.items); G.src.forEach((_, k) => need(!E.solved({ ...G, src: G.src.filter((_, j) => j !== k) }, end), 'ein Laser ist überflüssig')); }
  }
  return { kind, i, name: L.name, par: L.par, size: `${G.w}x${G.h}`, gems: G.gems, las: G.src.length, parts: [G.items.filter(m => !m.loose).length, G.items.filter(m => m.loose && m.k < 2).length, G.items.filter(m => m.k === 2).length].join('/'), n: s.n, worst, runs, err: [...err] };
}

if (!isMainThread) parentPort.on('message', t => parentPort.postMessage(run(t)));
else {
  const todo = [...E.LEVELS.keys()].reverse().map(i => ({ kind: 'level', i })).concat([...E.DAILY.keys()].map(i => ({ kind: 'tag', i }))), lv = [], day = [];
  await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url)), next = () => { const t = todo.shift(); if (t) w.postMessage(t); else { w.terminate(); done(); } };
    w.on('message', r => { (r.kind === 'level' ? lv : day)[r.i] = r; next(); }); w.on('error', fail); next();
  })));
  console.log('Nr  Name                Feld  Laser  Kristalle  fest/lose/Wände  Mindestzüge  kürzere Stellungen  Tipp max');
  for (const r of lv) console.log(`${String(r.i + 1).padStart(2)}  ${r.name.padEnd(18)}  ${r.size}  ${String(r.las).padStart(5)}  ${String(r.gems).padStart(9)}  ${r.parts.padStart(15)}  ${String(r.par).padStart(11)}  ${r.n.toLocaleString('de').padStart(18)}  ${r.worst.toFixed(0).padStart(5)} ms  ${r.err.length ? 'FEHLER: ' + r.err.join('; ') : 'ok'}`);
  for (const r of day) if (r.err.length) console.log(`Tag ${r.i}: FEHLER ${r.err.join('; ')}`);
  const bad = [...lv, ...day].filter(r => r.err.length).length, uniq = new Set(E.DAILY).size;
  if (uniq !== E.DAILY.length) console.log('Doppelte Tagesrätsel:', E.DAILY.length - uniq);
  console.log(bad ? `\n${bad} Rätsel mit Fehlern` : `\nAlle ${lv.length} Level und ${day.length} Tagesrätsel lösbar, Mindestzüge bewiesen`);
  process.exit(bad || uniq !== E.DAILY.length ? 1 : 0);
}
