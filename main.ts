// Nonogram solver for make.fun "Build the best nonogram solver, 2 December 2026".
// Own implementation (no kit code copied): exact line solving by forward/backward
// DP, propagation to a fixed point, single-cell probing, and depth-first search.
// Deterministic: work is budgeted in line solves, never by the clock, so two runs
// write identical bytes. Node 22, stdlib only. Reads MAKEFUN_INPUT_DIR/<id>/puzzle.txt,
// writes MAKEFUN_OUTPUT_DIR/<id>/solution.txt ('#' filled, '.' empty).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0, FILLED = 1, EMPTY = 2;

// ---------- parsing ----------
function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number));
  const rows = lines.slice(1, 1 + height).map(clue);
  const cols = lines.slice(1 + height, 1 + height + width).map(clue);
  return { width, height, rows, cols };
}

// ---------- exact line solving ----------
// Solve one line: write into `out` the cells every placement consistent with
// `line` and `clue` agrees on (FILLED / EMPTY / UNKNOWN). Returns false on
// contradiction. Standard forward/backward DP over block placements.
function solveLine(line, clue, out) {
  const L = line.length, k = clue.length;
  // pref[j][i]: blocks 0..j-1 fit in cells [0,i). suff[j][i]: blocks j..k-1 fit in [i,L).
  const pref = new Uint8Array((k + 1) * (L + 1));
  const suff = new Uint8Array((k + 1) * (L + 1));
  const fillPref = new Int32Array(L + 1), emptyPref = new Int32Array(L + 1);
  for (let i = 0; i < L; i++) { fillPref[i + 1] = fillPref[i] + (line[i] === FILLED ? 1 : 0); emptyPref[i + 1] = emptyPref[i] + (line[i] === EMPTY ? 1 : 0); }
  const noFilled = (a, b) => fillPref[b] - fillPref[a] === 0;
  const noEmpty = (a, b) => emptyPref[b] - emptyPref[a] === 0;
  for (let i = 0; i <= L; i++) pref[i] = noFilled(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    for (let i = 1; i <= L; i++) {
      let ok = 0;
      if (line[i - 1] !== FILLED && pref[j * (L + 1) + i - 1]) ok = 1;
      const s = i - len;
      if (!ok && s >= 0 && noEmpty(s, i) && (s === 0 ? pref[(j - 1) * (L + 1)] : (line[s - 1] !== FILLED && pref[(j - 1) * (L + 1) + s - 1]))) ok = 1;
      pref[j * (L + 1) + i] = ok;
    }
  }
  if (!pref[k * (L + 1) + L]) return false;
  for (let i = 0; i <= L; i++) suff[k * (L + 1) + i] = noFilled(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    for (let i = L - 1; i >= 0; i--) {
      let ok = 0;
      if (line[i] !== FILLED && suff[j * (L + 1) + i + 1]) ok = 1;
      const e = i + len;
      if (!ok && e <= L && noEmpty(i, e) && (e === L ? suff[(j + 1) * (L + 1) + e] : (line[e] !== FILLED && suff[(j + 1) * (L + 1) + e + 1]))) ok = 1;
      suff[j * (L + 1) + i] = ok;
    }
  }
  // For each cell: can it be filled / empty in some consistent placement?
  const canFill = new Uint8Array(L), canEmpty = new Uint8Array(L);
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) { canFill[c] = 1; continue; }
    if (line[c] === EMPTY) { canEmpty[c] = 1; continue; }
    // empty: split blocks before/after c
    for (let j = 0; j <= k; j++) {
      if (pref[j * (L + 1) + c] && suff[j * (L + 1) + c + 1]) { canEmpty[c] = 1; break; }
    }
    // filled: some block j covering c
    for (let j = 0; j < k && !canFill[c]; j++) {
      const len = clue[j];
      for (let s = Math.max(0, c - len + 1); s <= Math.min(c, L - len); s++) {
        const e = s + len;
        if (!noEmpty(s, e)) continue;
        const left = s === 0 ? pref[j * (L + 1)] : (line[s - 1] !== FILLED && pref[j * (L + 1) + s - 1]);
        if (!left) continue;
        const right = e === L ? suff[(j + 1) * (L + 1) + e] : (line[e] !== FILLED && suff[(j + 1) * (L + 1) + e + 1]);
        if (right) { canFill[c] = 1; break; }
      }
    }
  }
  for (let c = 0; c < L; c++) {
    if (line[c] !== UNKNOWN) { out[c] = line[c]; continue; }
    if (!canFill[c] && !canEmpty[c]) return false;
    out[c] = canFill[c] && !canEmpty[c] ? FILLED : !canFill[c] && canEmpty[c] ? EMPTY : UNKNOWN;
  }
  return true;
}

// ---------- propagation ----------
function lineSolve(puzzle, grid, budget, dirtyRows = null, dirtyCols = null) {
  const { width: W, height: H, rows, cols } = puzzle;
  const rowDirty = dirtyRows ?? new Uint8Array(H).fill(1), colDirty = dirtyCols ?? new Uint8Array(W).fill(1);
  const rowBuf = new Int8Array(W), rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H), colOut = new Int8Array(H);
  let work = 0;
  for (let more = true; more;) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unk = 0;
      for (let x = 0; x < W; x++) { rowBuf[x] = grid[y * W + x]; if (rowBuf[x] === UNKNOWN) unk++; }
      if (!unk) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(rowBuf, rows[y], rowOut)) return { status: 'contradiction', work };
      for (let x = 0; x < W; x++) if (rowOut[x] !== rowBuf[x]) { grid[y * W + x] = rowOut[x]; colDirty[x] = 1; more = true; }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unk = 0;
      for (let y = 0; y < H; y++) { colBuf[y] = grid[y * W + x]; if (colBuf[y] === UNKNOWN) unk++; }
      if (!unk) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(colBuf, cols[x], colOut)) return { status: 'contradiction', work };
      for (let y = 0; y < H; y++) if (colOut[y] !== colBuf[y]) { grid[y * W + x] = colOut[y]; rowDirty[y] = 1; more = true; }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return { status: 'stuck', work };
  return { status: verify(puzzle, grid) ? 'solved' : 'contradiction', work };
}

function lineClue(cells) {
  const out = []; let run = 0;
  for (const c of cells) { if (c === FILLED) run++; else if (run) { out.push(run); run = 0; } }
  if (run) out.push(run);
  return out;
}
function verify(puzzle, grid) {
  const { width: W, height: H, rows, cols } = puzzle;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < H; y++) if (!same(lineClue(grid.subarray(y * W, (y + 1) * W)), rows[y])) return false;
  for (let x = 0; x < W; x++) {
    const col = []; for (let y = 0; y < H; y++) col.push(grid[y * W + x]);
    if (!same(lineClue(col), cols[x])) return false;
  }
  return true;
}

// ---------- probing ----------
// Try every unknown cell both ways (line-solve only, on copies). A value that
// contradicts is ruled out; cells both trials agree on are kept.
function probe(puzzle, grid, budget) {
  let work = 0;
  let r = lineSolve(puzzle, grid, budget);
  work += r.work;
  if (r.status !== 'stuck' || work > budget) return { status: r.status, work };
  const { width: W, height: H } = puzzle;
  for (let moved = true; moved;) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== UNKNOWN) continue;
      const trial = (v) => {
        const g = grid.slice(); g[cell] = v;
        const dr = new Uint8Array(H), dc = new Uint8Array(W);
        dr[(cell / W) | 0] = 1; dc[cell % W] = 1;
        // Only the trial cell's row/column are dirty, so the copy's
        // propagation re-solves just those lines first.
        const rr = lineSolve(puzzle, g, budget - work, dr, dc);
        return { grid: g, status: rr.status, work: rr.work };
      };
      const a = trial(FILLED); work += a.work;
      if (a.status === 'solved') { grid.set(a.grid); return { status: 'solved', work }; }
      const b = trial(EMPTY); work += b.work;
      if (work > budget) return { status: 'stuck', work };
      if (a.status === 'contradiction' && b.status === 'contradiction') return { status: 'contradiction', work };
      if (a.status === 'contradiction' || b.status === 'contradiction') {
        grid.set(a.status === 'contradiction' ? b.grid : a.grid);
        moved = true; continue;
      }
      let changed = false;
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) { grid[i] = a.grid[i]; changed = true; }
      }
      if (changed) {
        r = lineSolve(puzzle, grid, budget - work); work += r.work;
        if (r.status !== 'stuck') return { status: r.status, work };
        moved = true;
      }
    }
  }
  return { status: 'stuck', work };
}

// ---------- DFS ----------
// Branch on the first unknown cell of the line (row or column) with the fewest
// unknown cells. Probing at every node is expensive, so probe only at the root.
function branchCell(puzzle, grid) {
  const { width: W, height: H } = puzzle;
  let best = -1, bestCount = Infinity;
  for (let y = 0; y < H; y++) {
    let n = 0, first = -1;
    for (let x = 0; x < W; x++) if (grid[y * W + x] === UNKNOWN) { n++; if (first < 0) first = y * W + x; }
    if (n && n < bestCount) { bestCount = n; best = first; }
  }
  for (let x = 0; x < W; x++) {
    let n = 0, first = -1;
    for (let y = 0; y < H; y++) if (grid[y * W + x] === UNKNOWN) { n++; if (first < 0) first = y * W + x; }
    if (n && n < bestCount) { bestCount = n; best = first; }
  }
  return best;
}

function search(puzzle, budget) {
  let work = 0, out = false;
  // Probing is worth it on small/medium puzzles, where it settles cells fast.
  // On the 60-70 ones it burns the whole budget on probe trials that settle
  // almost nothing, so there we go straight to DFS with line solving.
  const useProbe = puzzle.width * puzzle.height <= 2500;
  const settle = (grid, depth) => {
    const r = (useProbe && depth === 0) ? probe(puzzle, grid, budget - work) : lineSolve(puzzle, grid, budget - work);
    work += r.work;
    if (work > budget) out = true;
    return r.status;
  };
  const visit = (grid, depth) => {
    if (out) return null;
    const status = settle(grid, depth);
    if (out || status === 'contradiction') return null;
    if (status === 'solved') return grid;
    const cell = branchCell(puzzle, grid);
    if (cell < 0) return null;
    for (const v of [FILLED, EMPTY]) {
      const g = grid.slice(); g[cell] = v;
      const sol = visit(g, depth + 1);
      if (sol) return sol;
      if (out) return null;
    }
    return null;
  };
  const sol = visit(new Int8Array(puzzle.width * puzzle.height), 0);
  return { solution: sol, work, complete: !out };
}

// ---------- main ----------
// Budget (line solves) per puzzle, scaled by size: small puzzles need little,
// the 60-70 ones get the most. Total practice-set work stays far under the
// 60 s wall; see README for measured times.
function budgetFor(puzzle) {
  const n = puzzle.width * puzzle.height;
  if (n <= 900) return 10000;
  if (n <= 2500) return 100000;
  // The 60-70 puzzles are not solved by this search at any budget we can
  // afford (the kit's own probe+DFS also fails them at 200k work), so cap
  // their spend: a partial grid scores 0 either way, and the wall budget
  // (60 s, server slower than here) is shared across all ten.
  return 40000;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const puzzle = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const { solution } = search(puzzle, budgetFor(puzzle));
  const grid = solution ?? new Int8Array(puzzle.width * puzzle.height);
  const rows = [];
  for (let y = 0; y < puzzle.height; y++) {
    let row = '';
    for (let x = 0; x < puzzle.width; x++) row += grid[y * puzzle.width + x] === FILLED ? '#' : '.';
    rows.push(row);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), rows.join('\n') + '\n');
}
