// Prüft alle Level des ausgelieferten Spiels: node pruefen.mjs
// Liest Engine und Level direkt aus index.html, prüft also genau das, was gespielt wird.
//  1. Breitensuche über echte Spielzüge (drehen, verschieben), ohne den eingebauten Löser:
//     beweist, dass das Level lösbar ist und dass es mit weniger als "par" Zügen nicht geht.
//  2. Tipp-Knopf: Von der Startstellung und von zufällig verstellten Brettern aus
//     führen die Tipps immer zur Lösung, und die angekündigte Zugzahl stimmt.
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const code = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E = new Function(code + '\nreturn { LEVELS, parse, trace, solve, solved, apply, free, step, turn, two, starsFor };')();

function bfs(G, par) {
  const N = G.w * G.h, fixed = G.items.filter(m => !m.loose), loose = G.items.filter(m => m.loose);
  const F = fixed.length, K = loose.length, bits = F + 7 * K;
  if (N > 64 || bits > 30) throw new Error('Zustandsraum zu groß');
  const next = new Int8Array(N * 4), at = new Int8Array(N).fill(-1), ok = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    for (let d = 0; d < 4; d++) { const n = E.step(G, c, d); next[c * 4 + d] = n < 0 || G.wall[n] || n === G.src ? -1 : n; }
    ok[c] = !G.wall[c] && G.gem[c] < 0 && c !== G.src && !fixed.some(m => m.c === c) ? 1 : 0;
  }
  fixed.forEach((m, i) => at[m.c] = i);
  const all = (1 << G.gems) - 1, slot = new Int32Array(K);
  const pack = (f, a) => {               // lose Spiegel sind gleichwertig: sortiert ablegen
    let [x, y, z] = [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0], t;
    if (K > 1 && x > y) { t = x; x = y; y = t; }
    if (K > 2) { if (y > z) { t = y; y = z; z = t; } if (x > y) { t = x; x = y; y = t; } }
    return f | (K > 0 ? x << F : 0) | (K > 1 ? y << F + 7 : 0) | (K > 2 ? z << F + 14 : 0);
  };
  const win = s => {
    for (let k = 0; k < K; k++) slot[k] = s >> F + 7 * k & 127;
    let c = G.src, d = G.dir, hit = 0;
    for (;;) {
      c = next[c * 4 + d]; if (c < 0) return false;
      if (G.gem[c] >= 0) { hit |= 1 << G.gem[c]; if (hit === all) return true; continue; }
      let o = -1;
      if (at[c] >= 0) o = s >> at[c] & 1; else for (let k = 0; k < K; k++) if (slot[k] >> 1 === c) o = slot[k] & 1;
      if (o >= 0) d = o ? d ^ 1 : 3 - d;
    }
  };
  const seen = new Uint32Array(Math.ceil(2 ** bits / 32));
  const start = pack(fixed.reduce((a, m, i) => a | m.o << i, 0), loose.map(m => m.c << 1 | m.o));
  let layer = [start], total = 1; seen[start >>> 5] |= 1 << (start & 31);
  if (win(start)) return { depth: 0, total };
  const busy = new Uint8Array(N), a = [];
  for (let depth = 1; layer.length; depth++) {
    // Alle kürzeren Zugfolgen sind hier bereits vollständig durchsucht. Die erste
    // Lösung in dieser Ebene beweist also die Mindestzahl, der Rest kann entfallen.
    const out = []; let found = false;
    const add = t => { if (seen[t >>> 5] >>> (t & 31) & 1) return; seen[t >>> 5] |= 1 << (t & 31); total++; out.push(t); if (win(t)) found = true; };
    for (const s of layer) {
      if (found) return { depth, total };
      for (let i = 0; i < F; i++) add(s ^ 1 << i);
      for (let k = 0; k < K; k++) { a[k] = s >> F + 7 * k & 127; busy[a[k] >> 1] = 1; }
      const f = s & (1 << F) - 1;
      for (let k = 0; k < K; k++) {
        const old = a[k];
        a[k] = old ^ 1; add(pack(f, a));
        for (let c = 0; c < N; c++) if (ok[c] && !busy[c]) { a[k] = c << 1 | old & 1; add(pack(f, a)); }
        a[k] = old;
      }
      for (let k = 0; k < K; k++) busy[a[k] >> 1] = 0;
    }
    if (found) return { depth, total };
    if (depth > par + 1) break;
    layer = out;
  }
  return null;
}

function check(i) {
  const L = E.LEVELS[i], G = E.parse(L.map), err = [], need = (v, t) => v || err.push(t);
  need(L.map.every(r => r.length === G.w), 'Zeilen verschieden lang');
  need((L.map.join('').match(/[>v<^]/g) || []).length === 1, 'nicht genau eine Quelle');
  need(G.gems > 0, 'kein Kristall');
  need(!E.solved(G, G.items), 'schon beim Start gelöst');
  const b = bfs(G, L.par);
  need(b, 'NICHT LÖSBAR'); if (b) need(b.depth === L.par, `par ${L.par}, bewiesen ${b.depth}`);

  let worst = 0, runs = 0, seed = 7 + i;
  const rnd = n => (seed = seed * 48271 % 2147483647) % n;
  const follow = items => {               // nur Tipps befolgen, bis gelöst
    let left = null; runs++;
    for (let n = 0; n < 20; n++) {
      if (E.solved(G, items)) { need(left === null || left === 0, 'Tipp-Zugzahl falsch'); return n; }
      const t = performance.now(), r = E.solve(G, items); worst = Math.max(worst, performance.now() - t);
      if (!r || !r.moves.length) { need(false, 'Tipp findet nichts'); return -1; }
      need(r.moves.length === r.cost, 'Zugplan passt nicht zu den Kosten');
      if (left !== null) need(r.cost === left, 'Tipp bringt nicht näher ans Ziel');
      const mv = r.moves[0];
      need(mv.turn || G.items[mv.i].loose && E.free(G, items, mv.to), 'Tipp ist kein erlaubter Zug');
      items = E.apply(items, mv); left = r.cost - 1;
    }
    need(false, 'Tipps führen nicht zum Ziel'); return -1;
  };
  need(follow(G.items) === L.par, 'Tipps ab Start brauchen mehr als par');
  for (let k = 0; k < 12; k++) {
    let it = G.items;
    for (let n = 0; n < 12; n++) {
      const j = rnd(it.length), c = rnd(G.w * G.h);
      if (it[j].loose && rnd(2) && E.free(G, it, c)) it = E.apply(it, { i: j, to: c }); else it = E.apply(it, { i: j, turn: true });
    }
    follow(it);
  }
  need(E.starsFor(L.par, L.par) === 3 && E.starsFor(L.par, L.par + 1) === 2 && E.starsFor(L.par, E.two(L.par) + 1) === 1, 'Sternegrenzen');
  return { i, name: L.name, size: `${G.w}x${G.h}`, gems: G.gems, fixed: G.items.filter(m => !m.loose).length, loose: G.items.filter(m => m.loose).length,
    par: L.par, two: E.two(L.par), proof: b?.depth, total: b?.total, runs, worst, err };
}

if (!isMainThread) { parentPort.on('message', i => parentPort.postMessage(check(i))); }
else {
  const todo = E.LEVELS.map((_, i) => i).reverse(), res = [];   // schwere zuerst
  await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url));
    const next = () => { const i = todo.shift(); if (i === undefined) { w.terminate(); done(); } else w.postMessage(i); };
    w.on('message', r => { res[r.i] = r; next(); }); w.on('error', fail); next();
  })));
  console.log('Nr  Name              Feld  Kristalle  fest/lose  3★  2★  bewiesen  Stellungen geprüft  Tipp max');
  for (const r of res) {
    console.log(`${String(r.i + 1).padStart(2)}  ${r.name.padEnd(16)}  ${r.size}  ${String(r.gems).padStart(9)}  ${(r.fixed + '/' + r.loose).padStart(9)}  ${String(r.par).padStart(2)}  ${String(r.two).padStart(2)}  ${String(r.proof).padStart(8)}  ${r.total?.toLocaleString('de').padStart(18)}  ${r.worst.toFixed(0).padStart(5)} ms  ${r.err.length ? 'FEHLER: ' + [...new Set(r.err)].join('; ') : 'ok'}`);
  }
  const bad = res.filter(r => r.err.length).length;
  console.log(bad ? `\n${bad} Level mit Fehlern` : `\nAlle ${res.length} Level lösbar, Mindestzüge bewiesen, ${res.reduce((a, r) => a + r.runs, 0)} Tipp-Durchläufe ok`);
  process.exit(bad ? 1 : 0);
}
