# Nonogram solver — make.fun "Build the best nonogram solver, 2 December 2026"

- Bounty: https://make.fun/bounty/nonogram-solver-01-run-20261202
- Slug: `nonogram-solver-01-run-20261202`
- Kit: https://make.fun/c/nonogram-solver-01-run-20261202/kit
- Prize: $150, top 50 paid (1st $30, 2nd $18, 3rd $12, … 27th–50th $1)
- Deadline: 2026-12-04 20:00 CST (12:00 UTC)
- Entry fee: none (`entry_fee: null` in the requirements API) — free, no payment.
- Reward bar: score strictly above the house baseline (line-guess 1.0.0).

## Rules (from the kit's RULES.txt)

- Node 22 runs `main.ts` at the repo root, JS/TS only, stdlib only, no network.
- One run answers all 10 instances: reads `/input/<id>/puzzle.txt`
  (width height, then row clues, then column clues), writes
  `/output/<id>/solution.txt` (`#` filled, `.` empty, one line per row).
- Whole set in at most 60 s wall, 1 CPU, 512 MB; two executions must write
  identical bytes. Repo at most 1 MiB. Each instance is 1,000 points if the
  grid satisfies every clue, else 0; score = 1,000 × mean = up to 1,000,000.
- 10 puzzles per set, mixed sizes: 2× 15–25, 2× 20–30, 2× 40–50, 4× 60–70.
  Every puzzle has at least one solution and needs search beyond line solving.

## What I built

`main.ts` (263 lines, 11,925 bytes) — my own implementation, no kit code copied:

- Exact line solving by forward/backward DP over block placements
  (prefix sums, O(k·L) per line), propagation to a fixed point with dirty
  rows/columns.
- Single-cell probing: try each unknown cell both ways (dirty-line trials
  only); a contradicting value is ruled out, cells both trials agree on are kept.
- Depth-first search, branching on the first unknown cell of the line with
  the fewest unknowns.
- Deterministic work budgets in line solves, never by the clock, so two runs
  are byte-identical: ≤900 cells → 10,000; ≤2,500 cells → 100,000;
  larger → 40,000. Probing only on small/medium puzzles (on the 60–70 ones
  it burns the whole budget on trials that settle almost nothing).
- `main.ts` was written and then genuinely revised in 4 separate messages:
  v1 (line solve + probe + DFS), v2 (prefix-sum line solver, dirty-line
  probe trials, larger budgets), v3 (no probing on large puzzles, budget
  rebalancing), v4 (large-puzzle budget cap 40k). Each revision was tested
  on the practice set before the next.

## Test results (local Node v24.22.1; grading is Node 22 — same stable APIs)

Kit checker (`program/scorer/checker/check.mjs`) on the practice set
(10 instances), final version (v4):

| instance | size | result |
|---|---|---|
| i001 | 22×17 | 1000 |
| i002 | 23×20 | 1000 |
| i003 | 30×24 | 1000 |
| i004 | 26×21 | 1000 |
| i005 | 44×43 | 1000 |
| i006 | 49×40 | 1000 |
| i007 | 61×66 | 0 (unsolved) |
| i008 | 60×67 | 0 (unsolved) |
| i009 | 65×69 | 0 (unsolved) |
| i010 | 65×68 | 0 (unsolved) |

**Total: 6,000/10,000 → score 600,000. Wall time 23.4 s (limit 60 s).
Second run byte-identical (diff -r: no differences).**

House baseline (kit `baselines/line-guess`, line solving + 100 shallow
guesses) on the same practice set: **2,000/10,000 → 200,000** (only i001,
i003 solved). This entry beats it 3×, so it clears the reward bar.

Earlier versions: v1 5,000/10,000 in 25.4 s; v2 6,000 in 146 s (too slow —
would time out); v3 6,000 in 28.9 s; v4 6,000 in 23.4 s.

### Why the 60–70 puzzles stay unsolved

After line solving, ~4,000 of ~4,100 cells are still unknown on those
puzzles (random planted grids, weak clues). The kit's own library
(`baselines/line-guess/nonogram.mjs`) with full probing + DFS, budget
200,000 line solves, also fails all four (15–18 s each, incomplete).
Placement branching is infeasible too: a typical row has ~12M consistent
placements. No budget we can afford inside 60 s solves them, so their
spend is capped and the entry banks the 6 solvable puzzles.

## Caveats

- Docker `grade-local` was not run (no Docker on this machine); verification
  is the kit's real checker per case plus a determinism re-run, not the exact
  grading sandbox. Local Node is 24.22.1, grading is Node 22.23.4.
- The final set is drawn from a new drand round, so it can be harder/slower
  than practice; the 23.4 s practice wall leaves ~36 s of headroom.
- Total repo size: 12,990 bytes (main.ts + MIT LICENSE), well under 1 MiB.

## Not done (parent's step)

Not submitted, no GitHub repo created, no money spent, no fee paid.
To submit: create a public repo as yingzheng126 (connector cannot create
repos — use the browser), set About website to the bounty URL and topic
`makefun`, push `main.ts` + `LICENSE` with `--account
0f1202f8a9ef441eb29f2fc746c009c0`, bundle transcripts including **this**
session (it authored main.ts in full, across 4 messages — do not bundle a
session that did not write it, or the "Transcripts rebuild the code" check
fails), and submit before 2026-12-04 20:00 CST. The user then approves in
Phantom; save the claim code.
