# ♟ KAIZEN CHESS ANALYZER — Full Task List for TRAE
> **Input Requirements Audit · Move Classifier · Export Fix · Example Data**
> Complete tasks in order: T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9

---

## How To Use This Document

This document is your single source of truth before touching any code. It is split into three phases:

- **PHASE 1 (T1–T4)** — Fix every input requirement that is currently broken or missing. All 59 export columns must produce correct data before we build the classifier.
- **PHASE 2 (T5–T7)** — Implement the move classifier inside the frontend. One self-contained function that reads the already-fixed export data and outputs a classification label for every move.
- **PHASE 3 (T8–T9)** — Test and iterate by comparing classifier output with chess.com ground-truth labels.

---

## System Architecture Quick Reference

```
Frontend (useChessGame.js)
  → analyzePosition(fen, depth:18, multipv:5, played_move)
  → POST /api/analyze   → Stockfish (MultiPV5 + searchmoves)
  → POST /ai/pipeline   → chess_pipeline.py (14 position tables)

Analyze.jsx
  → handleExportExcel() / handleCopyCSV()
  → reads analysis[] + pipelineData[] → builds 59 columns → .xlsx
```

**Key state arrays:**
- `analysis[idx]` — Stockfish result for position at index `idx`
  - Contains: `{ bestmove, score, depth, pv, lines:[{multipv, score, pv}], playedMoveEval? }`
  - `lines[]` = MultiPV top-5. `playedMoveEval` = searchmoves result (only when played move is NOT in top-5)
- `pipelineData[idx]` — chess_pipeline.py result for position `idx`
  - Contains: `{ tables: { t1..t16 } }`
  - `t7.legal_moves` = array of UCI strings (length = legal move count)

**Index convention:**
- `idx` = current position index in `timeline[]`
- `targetIdx = idx > 0 ? idx - 1 : 0` = index of the position BEFORE the move was played
- Pipeline data and engine alternatives for a move always come from `targetIdx`, NOT `idx`

---

---

# T1 — Fix `played_move` Index in `analyzePosition()`

**File:** `frontend/src/hooks/useChessGame.js` — around line 412
**Priority:** 🔴 CRITICAL — must fix first
**Time:** ~5 minutes

## Problem

When `analyzePosition(pos, t, cr, ep, idx)` is called for position `idx`, it currently does:

```js
// useChessGame.js ~line 412 — CURRENT (WRONG)
const moveAtThisPos = history[idx] || null;
const played_move = moveAtThisPos ? moveAtThisPos.uci : null;
```

`history[idx]` is the move that will be played **FROM** position `idx` to reach position `idx+1`. That is the **next** move, not the move that created position `idx`.

What we actually need is `history[idx - 1]` — the move that was just played **to arrive at** position `idx`. The backend uses `played_move` to run `searchmoves` on the FEN of position `idx` and return the exact eval of that played move. If we send the wrong UCI, `playedMoveEval` in the backend response will be for the wrong move, and Column 5 ("Played Move Evaluation") in the export will be wrong, which cascades into Column 7 (Delta) also being wrong.

## Fix

```js
// useChessGame.js ~line 412 — FIXED
const moveAtThisPos = idx > 0 ? history[idx - 1] : null;
const played_move = moveAtThisPos ? moveAtThisPos.uci : null;
```

## Verification

After this fix, when you analyze a game and export, Column 5 "Played Move Evaluation" should equal the value Stockfish gives when evaluating the position **after** the move from the mover's perspective. For move 1 (White d3):
- `analysis[1]` is called with `played_move = "d2d3"` (correct — that's what got us to position 1)
- Backend runs `searchmoves d2d3` on the starting FEN
- Returns `playedMoveEval = { type: "cp", value: -5 }` (i.e. -0.05 pawns)
- Export Col 5 = `-0.05` ✅

---

---

# T2 — Fix `pipe` Source Index in Both Export Functions

**File:** `frontend/src/Analyze.jsx` — inside `handleCopyCSV()` (~line 148) AND `handleExportExcel()` (~line 407)
**Priority:** 🔴 CRITICAL — fixes ~15 columns at once
**Time:** ~10 minutes

## Problem

In both export functions, each row at index `idx` represents the state **after** move `idx-1` was played. The pipeline data that describes what the position looked like **before** the move (what the player actually saw when deciding) lives at `pipelineData[targetIdx]` where `targetIdx = idx > 0 ? idx - 1 : 0`.

Currently both functions do:

```js
// Analyze.jsx — CURRENT (WRONG) in both handleCopyCSV and handleExportExcel
const pipe = pipelineData[idx]?.tables || {};
```

This reads the pipeline of the position **after** the move — i.e., what the board looks like after the piece has moved. This means:
- Captures/Sacrifices show what's capturable **after** the move (wrong)
- Hanging Pieces show pieces hanging **after** the move (wrong)
- King Safety, Pawn Structure, Mobility, Space, Pins, Forks — all reflect the **result** of the move, not the position the player was deciding in

## Fix

In **both** `handleCopyCSV()` and `handleExportExcel()`, find where `targetIdx` is computed (it's already there for the alternatives block) and change the pipe assignment:

```js
// Analyze.jsx — FIXED in both functions
const targetIdx = idx > 0 ? idx - 1 : 0;  // already computed above
const pipe = pipelineData[targetIdx]?.tables || {};  // CHANGED from idx to targetIdx
```

> ⚠️ Make sure you change it in BOTH functions — `handleCopyCSV` and `handleExportExcel`. They have duplicated logic.

## Columns Fixed by This Change

| Column # | Column Name | Before Fix | After Fix |
|---|---|---|---|
| 11 | Legal Moves | Count from after-move position | Count from before-move position ✅ |
| 13 | Captures | Captures available after move | Captures available before move ✅ |
| 14 | Sacrifices | Sacs after move | Sacs before move ✅ |
| 15 | Game Phase | Phase after move | Phase before move ✅ |
| 24-25 | Hanging/Loose Pieces | Pieces hanging after move | Pieces hanging before move ✅ |
| 26-35 | King Safety, Pawn Structure, Mobility | After-move values | Before-move values ✅ |
| 36-38 | Space Control / Ratio | After move | Before move ✅ |
| 39-40 | Pins / Forks | After move | Before move ✅ |
| 41-45 | Endgame, Risk, Evaluation | After move | Before move ✅ |

## Example: Move 1 (White plays d3)

| Column | Before Fix (pipelineData[1] = after d3) | After Fix (pipelineData[0] = starting pos) |
|---|---|---|
| Legal Moves | 29 (after d3, Black has 20, White has 29) | 20 (starting position) |
| Game Phase | Opening | Opening |
| Board Density | 0.484 (32 pieces after d3) | 0.500 (32 pieces at start — same here but matters later) |
| Captures | Available captures after d3 | Available captures at start (none) |

---

---

# T3 — Fix Win % Formula (Column 8)

**File:** `frontend/src/Analyze.jsx` — inside both `handleCopyCSV()` (~line 201) and `handleExportExcel()` (~line 454)
**Priority:** 🟠 HIGH
**Time:** ~10 minutes

## Problem

Both export functions compute Win % using a piecewise linear formula:

```js
// Analyze.jsx — CURRENT (WRONG for export)
if (v >= 8) winPct = 100;
else if (v >= 4) winPct = 90 + ((v - 4) / 4) * 10;
else if (v >= 0) winPct = 50 + (v / 4) * 40;
else if (v >= -4) winPct = 10 + ((v + 4) / 4) * 40;
else if (v >= -8) winPct = 0 + ((v + 8) / 4) * 10;
else winPct = 0;
```

Chess.com uses a logistic (sigmoid) function. The piecewise approximation gives noticeably different values for middle-range evals (+1 to +3 pawns), which are the most common positions in actual games and the most important for our classification work.

## Fix

Replace the entire `winPct` calculation block in **both** export functions with:

```js
// Analyze.jsx — FIXED in both handleCopyCSV and handleExportExcel
let winPct;
if (s.type === 'mate') {
  winPct = v > 0 ? 100 : 0;
} else {
  // chess.com logistic formula
  winPct = (1 / (1 + Math.pow(10, -v * 100 / 400))) * 100;
}
winPctStr = winPct.toFixed(1) + '%';
```

Where `v` is the eval in pawns from **White's perspective** (already computed above as: `let v = s.type === 'cp' ? s.value / 100 : s.value; if (turnOfAnalysis === 'b') v = -v;`).

> ⚠️ The `evalPercent` used for the **UI evaluation bar** in `useChessGame.js` uses piecewise linear — leave that alone. Only change the export functions.

## Formula Comparison

| Eval (White pawns) | Piecewise (current) | Logistic (correct chess.com) |
|---|---|---|
| +0.38 | 53.8% | 53.8% ✅ (close here) |
| +1.00 | 60.0% | 63.7% ← different |
| +2.00 | 70.0% | 75.9% ← different |
| +3.00 | 80.0% | 86.0% ← different |
| +4.00 | 90.0% | 90.9% ← slightly different |
| 0.00 | 50.0% | 50.0% ✅ |
| -0.38 | 46.2% | 46.2% ✅ |
| -1.00 | 40.0% | 36.3% ← different |

---

---

# T4 — Verify Legal Moves Count (Column 11)

**File:** `frontend/src/Analyze.jsx` — inside both export functions, the `baseInfo` array
**Priority:** 🟠 HIGH (verify — should be auto-fixed after T2)
**Time:** ~5 minutes

## What to check

After T2 is applied (pipe reads `pipelineData[targetIdx]`), Column 11 reads:

```js
pipelineData[targetIdx]?.tables?.t7?.legal_moves?.length || 'N/A'
```

`t7.legal_moves` in `chess_pipeline.py` returns a list of UCI strings for ALL legal moves at that position. `.length` gives the count. This is correct after T2.

## Verify these specific values

Load the reference game (PGN: `1. d3 d5 2. Nf3 c5 3. c3 Nc6`) and export. Column 11 should show:

| Move | Expected Legal Count |
|---|---|
| Start (row 0) | 20 |
| After 1. d3 (row 1) | 20 (Black to move, 20 responses) |
| After 1...d5 (row 2) | 29 (White, many options open) |
| After 2. Nf3 (row 3) | 22 (Black, normal opening) |

If any show `'N/A'`, it means `pipelineData[targetIdx]` is not loaded yet at export time. In that case, add a fallback using the `legalMovesCount` value from `useChessGame.js` which uses `getLegalMoves()` client-side.

---

---

# T5 — Add `classifyMove()` Function to `Analyze.jsx`

**File:** `frontend/src/Analyze.jsx` — add at the **top of the file**, before the `AnalyzePage` component declaration
**Priority:** 🟡 MEDIUM (do after T1-T4 are verified)
**Time:** ~20 minutes

## What this function does

Takes one row of computed values and returns a string label matching chess.com's move classification system:
`"forced"` | `"best"` | `"excellent"` | `"good"` | `"inaccuracy"` | `"mistake"` | `"blunder"` | `"miss"` | `"great move"`

## Complete Function — Copy Exactly

Add this **above** `const AnalyzePage = () => {` in `Analyze.jsx`:

```js
// ── MOVE CLASSIFIER v1 ────────────────────────────────────────────────────
// All WP values are from the MOVER's perspective (0 to 1).
// wp_loss > 0 means the move was worse than keeping the position.
// mover_gap = Line1_eval - played_eval (mover perspective). 0 = played best move.
// gap_l1l2 = spread between Line1 and Line2 evals (mover perspective).
// played_rank = 1-5 if move is in top 5 MultiPV lines, null if not.
function classifyMove({
  wp_loss,      // number: WP(before) - WP(after), mover perspective, positive = worse
  wp_before,    // number: mover's win probability BEFORE the move (0-1)
  wp_after,     // number: mover's win probability AFTER the move (0-1)
  mover_gap,    // number: Line1_eval - played_eval (mover perspective). 0 = perfect.
  played_rank,  // number|null: rank in top-5 lines (1=best), or null if not in top 5
  gap_l1l2,     // number: Line1_eval - Line2_eval (mover perspective). Large = Line1 is clearly best.
  legal_count,  // number: total legal moves available before this move was played
  is_top1       // boolean: true if played move = engine's top choice
}) {
  const wl  = wp_loss   ?? 0;
  const wpb = wp_before ?? 0.5;
  const wpa = wp_after  ?? 0.5;
  const g   = mover_gap ?? 0;
  const gll = gap_l1l2  ?? 0;
  const rank = played_rank; // null or 1-5

  // ── 1. FORCED ─────────────────────────────────────────────────────────────
  // Only one legal move available — not a choice, no classification possible
  if (legal_count === 1) return 'forced';

  // ── 2. BLUNDER (catastrophic loss) ────────────────────────────────────────
  // Losing more than 60% win probability in one move
  if (wl > 0.60) return 'blunder';
  // Was winning (≥70%), lost a lot AND now losing (<45%)
  if (wl > 0.25 && wpb >= 0.70 && wpa < 0.45) return 'blunder';

  // ── 3. MISS (had winning position, dropped it) ────────────────────────────
  // chess.com's "Miss": player had a clearly winning position and failed to
  // press the advantage or missed a winning resource, but didn't blunder outright
  if (wpb >= 0.75 && wl >= 0.20 && wpa >= 0.55) return 'miss';
  if (wpb >= 0.75 && wl >= 0.10 && wpa >= 0.50) return 'miss';
  if (wpb >= 0.60 && wpa <= 0.45 && wl >= 0.13) return 'miss';
  if (wpb >= 0.55 && wl >= 0.18) return 'miss';
  if (wpb < 0.45  && wl >= 0.20) return 'miss'; // was losing, went even more losing

  // ── 4. BLUNDER (large loss into losing position) ──────────────────────────
  if (wl > 0.20 && wpa < 0.35) return 'blunder';

  // ── 5. GREAT MOVE (clearly the only winning move, massive gap to alternatives)
  // gll ≥ 3.5 means Line1 is 3.5 pawns better than Line2 — this move is THE move
  if (is_top1 && g === 0 && gll >= 3.5) return 'great move';

  // ── 6. RANK-BASED CLASSIFICATION ──────────────────────────────────────────
  // When played move IS in top-5 lines, use rank + gap to engine best
  if (is_top1 && g === 0) return 'best';

  if (rank === 2) {
    if (g <= 0.10) return 'best';       // so close to best it's essentially equal
    if (g <= 0.55) return 'excellent';  // good move, slightly inferior
    return 'good';                       // noticeably worse but not an error
  }

  if (rank === 3) {
    if (g <= 0.10) return 'excellent';
    if (g <= 0.55) return 'good';
    if (g <= 1.60) return 'inaccuracy';
    return 'mistake';
  }

  if (rank === 4) {
    if (g <= 0.85) return 'inaccuracy';
    return 'mistake';
  }

  if (rank === 5) {
    if (g <= 0.25) return 'excellent';
    if (g <= 0.60) return 'good';
    return 'inaccuracy';
  }

  // ── 7. NOT IN TOP 5 — use exact mover_gap (from played_move searchmoves eval) ──
  // This path uses the exact Stockfish eval of the played move vs engine best
  if (g <= 0.50) return 'good';
  if (g <= 0.70) return wl > 0.07 ? 'inaccuracy' : 'good';
  if (g <= 1.20) return 'inaccuracy';
  if (g <= 2.50) return 'mistake';
  return 'blunder';
}
// ── END CLASSIFIER ─────────────────────────────────────────────────────────
```

## Classification Labels Reference

| Label | Symbol | Meaning |
|---|---|---|
| `forced` | ⚙ | Only legal move |
| `best` | ★ | Engine's top choice (or rank-2 with tiny gap) |
| `excellent` | ! | Very good move, near-best |
| `good` | ⊙ | Solid move, clear alternative existed |
| `inaccuracy` | ?! | Slightly worse than best, no serious harm |
| `mistake` | ? | Noticeably wrong, significant gap |
| `blunder` | ?? | Losing move or catastrophic error |
| `miss` | ↓ | Had winning position, let it slip |
| `great move` | !! | The only clearly winning move in a complex position |

---

---

# T6 — Add Classifier Input Computation Inside Export Functions

**File:** `frontend/src/Analyze.jsx` — inside both `handleCopyCSV()` and `handleExportExcel()`, after the existing eval/WP computation block
**Priority:** 🟡 MEDIUM
**Time:** ~30 minutes

## Where to add this code

In **both** export functions, after the block that computes `playedEvalStr`, `evalBeforeMove`, `delta`, and `winPctStr` — add the following. It uses the already-computed values, so put it right before the `baseInfo` array definition.

## Complete Code Block — Copy Into Both Export Functions

```js
// ── CLASSIFIER INPUTS ──────────────────────────────────────────────────────

// Logistic Win Probability helper (chess.com formula)
const logisticWP = (evalPawns) => {
  const v = parseFloat(evalPawns) || 0;
  return 1 / (1 + Math.pow(10, -v * 100 / 400));
};

// Eval numbers (White perspective, pawns)
const playedEvalNum  = parseFloat(playedEvalStr)  || 0;
const evalBeforeNum  = parseFloat(evalBeforeMove) || 0;

// Absolute win probabilities (White perspective)
const wpAfterWhite  = logisticWP(playedEvalNum);
const wpBeforeWhite = logisticWP(evalBeforeNum);

// Mover's win probability (flip for Black)
const moverWPBefore = actualTurn === 'w' ? wpBeforeWhite : (1 - wpBeforeWhite);
const moverWPAfter  = actualTurn === 'w' ? wpAfterWhite  : (1 - wpAfterWhite);
const moverWPLoss   = moverWPBefore - moverWPAfter; // positive = bad move

// Find played move rank in top-5 lines
const linesData   = analysis[targetIdx]?.lines || [];
const turnAtTarget = timeline[targetIdx]?.turn || 'w';
let playedRank = null;
for (let li = 0; li < linesData.length; li++) {
  if (moveData.uci && linesData[li].pv && linesData[li].pv.startsWith(moveData.uci)) {
    playedRank = li + 1;
    break;
  }
}
const isTop1 = playedRank === 1;

// Line 1 eval (White perspective)
const l1Raw  = linesData[0]
  ? (linesData[0].score.type === 'cp' ? linesData[0].score.value / 100 : linesData[0].score.value)
  : 0;
const l1Eval = turnAtTarget === 'b' ? -l1Raw : l1Raw; // convert to White perspective

// Line 2 eval (White perspective)
const l2Raw  = linesData[1]
  ? (linesData[1].score.type === 'cp' ? linesData[1].score.value / 100 : linesData[1].score.value)
  : l1Raw;
const l2Eval = turnAtTarget === 'b' ? -l2Raw : l2Raw;

// Mover gap: how far played move is from engine best (mover perspective)
// positive = played worse than best
const moverGap = actualTurn === 'w'
  ? l1Eval - playedEvalNum
  : playedEvalNum - l1Eval;  // for Black: if playedEvalNum is higher (less negative) than l1, that's worse

// Gap between Line1 and Line2 (mover perspective) — measures uniqueness of best move
const gapL1L2 = actualTurn === 'w'
  ? l1Eval - l2Eval
  : l2Eval - l1Eval;

// Legal move count (from pipeline of before-move position)
const legalCount = pipelineData[targetIdx]?.tables?.t7?.legal_moves?.length || 0;

// Run classifier
const moveClassification = idx === 0
  ? '—'  // Starting position row has no move
  : classifyMove({
      wp_loss:     moverWPLoss,
      wp_before:   moverWPBefore,
      wp_after:    moverWPAfter,
      mover_gap:   moverGap,
      played_rank: playedRank,
      gap_l1l2:    gapL1L2,
      legal_count: legalCount,
      is_top1:     isTop1
    });

// ── END CLASSIFIER INPUTS ──────────────────────────────────────────────────
```

## Important Notes on `moverGap` for Black

For Black moves, the engine returns scores from Black's perspective (side to move). A score of `-0.05` means Stockfish thinks Black has -0.05 from its own perspective, which is actually **+0.05 in White's favour**. 

The conversion `l1Eval = turnAtTarget === 'b' ? -l1Raw : l1Raw` converts everything to White's perspective first. Then `moverGap` for Black is `playedEvalNum - l1Eval` because Black wants **lower** White-perspective evals (more negative = better for Black). If `playedEvalNum` is higher (less negative) than `l1Eval`, Black played worse → positive `moverGap`.

## Example Values for Move 1 (White d3)

```
playedEvalNum  = -0.05   (d3 eval from White perspective)
evalBeforeNum  = +0.38   (starting position, best is e4)
wpAfterWhite   = logisticWP(-0.05) = 0.4988 = 49.9%
wpBeforeWhite  = logisticWP(+0.38) = 0.5380 = 53.8%
moverWPBefore  = 0.5380  (White)
moverWPAfter   = 0.4988  (White)
moverWPLoss    = 0.5380 - 0.4988 = 0.0392 = 3.9% loss
l1Eval         = +0.38   (e2e4 is best)
moverGap       = 0.38 - (-0.05) = 0.43
playedRank     = null    (d2d3 is not in top-5)
gapL1L2        = 0.38 - 0.33 = 0.05
classification = 'good'  (not in top-5, gap=0.43 ≤ 0.50)
```

---

---

# T7 — Add Column 60 "Move Classification" to Export

**File:** `frontend/src/Analyze.jsx` — headers arrays and dataRows return statements in BOTH export functions
**Priority:** 🟡 MEDIUM
**Time:** ~5 minutes

## Step 1 — Add to headers array (both functions)

Find the `headers` array in both `handleCopyCSV()` and `handleExportExcel()`. After `'Line 5 Sequence'`, add:

```js
'Move Classification'
```

Final headers array should end with:
```js
  'Line 4 Eval',
  'Line 4 Sequence',
  'Line 5 Eval',
  'Line 5 Sequence',
  'Move Classification'   // ← ADD THIS
];
```

## Step 2 — Add to dataRows return (both functions)

Find the return statement at the end of the `dataRows.map()` callback. Currently:
```js
return [...baseInfo, ...pipelineInfo, ...multiPVDetails];
```

Change to:
```js
return [...baseInfo, ...pipelineInfo, ...multiPVDetails, moveClassification];
```

## Result

The exported `.xlsx` will now have 60 columns, with the last column showing the classification for each move.

---

---

# T8 — Test & Verify Export

**Action:** Load reference PGN, export, compare with expected values
**Priority:** 🟢 VERIFICATION
**Time:** ~15 minutes

## Reference PGN to use

```pgn
1. d3 d5 2. Nf3 c5 3. c3 Nc6 4. Qc2 e5 5. e4 d4 6. Be2 f5 7. Bg5 Be7 8. Bxe7 Qxe7
```

Wait for the analysis progress bar to reach **100%** before exporting. (The bar is in the Header component and shows `analysisProgress`.)

## Expected Column Values (first 5 moves)

| Col | Move 0 (Start) | Move 1 (d3) | Move 2 (d5) | Move 3 (Nf3) | Move 4 (c5) |
|---|---|---|---|---|---|
| Move # | 0 | 1 | 1 | 2 | 2 |
| Turn | - | White | Black | White | Black |
| SAN | Start | d3 | d5 | Nf3 | c5 |
| UCI | - | d2d3 | d7d5 | g1f3 | c7c5 |
| Played Eval | 0.38 | -0.05 | -0.05 | -0.12 | +0.07 |
| Eval Before | 0.00 | +0.38 | -0.05 | 0.00 | -0.12 |
| Delta | +0.38 | -0.43 | 0.00 | -0.12 | +0.19 |
| Win % White | 50.0% | 49.4% | 49.4% | 47.0% | 51.7% |
| Legal Moves | 20 | 20 | 20 | 29 | 29 |
| Line 1 Eval | +0.38 | +0.38 | -0.05 | 0.00 | -0.13 |
| Classification | — | good | best | excellent | excellent |

## Checklist

- [ ] Win % at start = exactly `50.0%`
- [ ] Win % for d3 = `49.4%` (not `46.2%` which piecewise gives)
- [ ] Legal Moves at start row = `20`
- [ ] Played Eval for d3 = `-0.05` (not `+0.38`)
- [ ] Classification for d3 = `good`
- [ ] Classification for d5 = `best`
- [ ] No columns show `N/A` for pipeline data
- [ ] Line 1 Sequence shows actual UCI moves (e.g. `e2e4 e7e5 g1f3...`)

---

---

# T9 — Compare with Chess.com Ground Truth & Iterate

**Action:** Export full reference game, compare classification column with chess.com labels
**Priority:** 🟢 ITERATE
**Time:** ~30 minutes

## What to do

1. Export the full 75-move reference game
2. Open the exported `.xlsx`
3. Add a column with chess.com's actual labels (from the ground truth spreadsheet)
4. Count matches per category

## Known Classification Accuracy Baseline (from R5 validation work)

| Category | Expected Match Rate | Key Signal Used |
|---|---|---|
| `best` | ~85% | `is_top1` + rank-2 tiny gap |
| `miss` | ~100% | WP threshold rules |
| `blunder` | ~100% | WP catastrophic loss |
| `excellent` | ~35-40% | rank-2/3 gap thresholds (hardest category) |
| `good` | ~40-45% | rank-3/4 or not-in-5 small gap |
| `inaccuracy` | ~50% | gap 0.45-1.20 |
| `mistake` | ~20-30% | gap 1.20-2.50 |
| `great move` | ~50% | gL1L2 ≥ 3.5 (catches Qxe5 not Nf4) |

## What to bring back for threshold tuning

For every mismatch, record:

```
Move # | Actual | Computed | wp_loss | played_rank | mover_gap | gap_l1l2
```

The biggest improvement opportunities are:
1. **Inaccuracy vs Good** — the gap thresholds overlap significantly. Need more data to calibrate.
2. **Nf4 great move** — `gap_l1l2 = 0.40`, below the `3.5` threshold. Would need FEN-based capture detection (`board.is_capture(move)`) to fix.
3. **Excellent vs Best boundary** — rank-2 moves with gap 0.10-0.20 are ambiguous.

---

---

## Complete File Change Summary

| Task | File | Line(s) | Change Type |
|---|---|---|---|
| T1 | `useChessGame.js` | ~412 | `history[idx]` → `history[idx-1]` |
| T2 | `Analyze.jsx` | ~148, ~407 | `pipelineData[idx]` → `pipelineData[targetIdx]` (in both functions) |
| T3 | `Analyze.jsx` | ~201, ~454 | Replace piecewise with logistic WP formula (in both functions) |
| T4 | `Analyze.jsx` | ~253, ~510 | Verify `t7.legal_moves.length` reads `targetIdx` (auto-fixed by T2) |
| T5 | `Analyze.jsx` | Top of file | Add `classifyMove()` function before component |
| T6 | `Analyze.jsx` | Inside both export fns | Add classifier input computation block |
| T7 | `Analyze.jsx` | Headers + return | Add `'Move Classification'` col + `moveClassification` to return |

**No backend changes needed.** `index.js` correctly handles `searchmoves`, MultiPV, and `playedMoveEval`.

---

## Quick Debugging Guide

| Symptom | Likely Cause | Fix |
|---|---|---|
| Played Eval = same as Line 1 Eval for every move | T1 not applied — wrong `played_move` sent to backend | Apply T1 |
| Pipeline columns all show 'N/A' | `pipelineData` not loaded before export triggered | Wait for 100% progress bar |
| Legal Moves = wrong number | T2 not applied — reading `idx` not `targetIdx` | Apply T2 |
| Win % shows 60% for +1.0 pawn position | T3 not applied — still using piecewise formula | Apply T3 |
| Classification column missing | T7 not applied | Apply T7 |
| All moves classified as 'good' | T1 not applied — `mover_gap` always ~0 because `playedMoveEval` wrong | Apply T1 first |
| `classifyMove is not defined` error | T5 not applied — function not added to file | Apply T5 |
