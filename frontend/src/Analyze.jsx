import React, { useCallback } from 'react';
import * as XLSX from 'xlsx';
import { useChessGame } from './hooks/useChessGame';
import Header from './components/Header';
import LeftSidebar from './components/LeftSidebar';
import RightSidebar from './components/RightSidebar';
import GameControls from './components/GameControls';
import EvaluationBar from './components/EvaluationBar';
import DataPipelineTable from './components/DataPipelineTable';
import { Chessboard } from 'react-chessboard';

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

const AnalyzePage = () => {
  const {
    position,
    selected,
    targets,
    turn,
    castling,
    history,
    timeline,
    navIndex,
    setNavIndex,
    whiteAI,
    setWhiteAI,
    blackAI,
    setBlackAI,
    orientation,
    setOrientation,
    analysis,
    enPassantTarget,
    boardWidth,
    boardContainerRef,
    onSquareClick,
    onPieceDrop,
    resetBoard,
    loadPGN,
    evalPercent,
    displayScore,
    currentTurn,
    currentFEN,
    fenAtMove,
    navigateHistory,
    currentMove,
    bestMove,
    winPercent,
    bestMovesList,
    prevEval,
    playedMoveEval,
    legalMovesCount,
    analysisProgress,
    pipelineData,
  } = useChessGame();

  const handleCopyCSV = useCallback(() => {
    if (analysis.length === 0) {
      alert('No analysis data to copy.');
      return;
    }

    const positionToFEN = (pos, t, c, ep) => {
      const rows = [8, 7, 6, 5, 4, 3, 2, 1].map(r => {
        let empty = 0;
        let rowStr = '';
        ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].forEach(f => {
          const p = pos[f + r];
          if (!p) empty++;
          else {
            if (empty > 0) { rowStr += empty; empty = 0; }
            const char = p[1].toLowerCase();
            rowStr += p[0] === 'w' ? char.toUpperCase() : char;
          }
        });
        if (empty > 0) rowStr += empty;
        return rowStr;
      });
      return `${rows.join('/')} ${t} ${c || '-'} ${ep || '-'} 0 1`;
    };

    const headers = [
      'Move Number',
      'Turn',
      'SAN Move',
      'UCI Move',
      'Played Move Evaluation',
      'Evaluation (Before Move)',
      'Move Quality (Delta)',
      'Win % (White)',
      'FEN (Before Move)',
      'FEN (After Move)',
      'Legal Moves (At Move)',
      'Best Move Alternatives (At Move)',
      'Captures',
      'Sacrifices',
      'Game Phase',
      'Tempo',
      'Board Density',
      'White Space Dominance',
      'Black Space Dominance',
      'White Material',
      'Black Material',
      'Material Advantage',
      'Simplification',
      'Hanging Pieces',
      'Loose Pieces',
      'White King Attack Intensity',
      'White King Exposure',
      'Black King Attack Intensity',
      'Black King Exposure',
      'White King Mobility',
      'Black King Mobility',
      'White Pawn Islands',
      'White Doubled Pawns',
      'Black Pawn Islands',
      'Black Doubled Pawns',
      'White Avg Mobility',
      'Black Avg Mobility',
      'White Position Freedom',
      'Black Position Freedom',
      'White Space Controlled',
      'Black Space Controlled',
      'Space Ratio',
      'Pins',
      'Forks',
      'Endgame Proximity',
      'White Practical Risk',
      'Black Practical Risk',
      'Overall Evaluation',
      'Winning Plan',
      'Line 1 Eval',
      'Line 1 Sequence',
      'Line 2 Eval',
      'Line 2 Sequence',
      'Line 3 Eval',
      'Line 3 Sequence',
      'Line 4 Eval',
      'Line 4 Sequence',
      'Line 5 Eval',
      'Line 5 Sequence',
      'Move Classification'
    ];

    const dataRows = timeline.map((entry, idx) => {
      const moveData = history[idx - 1] || { san: 'Starting Position', color: 'w', uci: '-' };
      const moveNumber = Math.floor((idx + 1) / 2);
      const actualTurn = idx === 0 ? 'w' : (history[idx - 1].color);
      
      const data = analysis[idx];
      const prevData = idx > 0 ? analysis[idx - 1] : null;
      const targetIdx = idx > 0 ? idx - 1 : 0;
      const pipe = pipelineData[targetIdx]?.tables || {};

      // Re-calculating FENs for each row accurately
      const rowFenAfter = positionToFEN(entry.position, entry.turn, entry.castling, entry.enPassantTarget);
      const rowFenBefore = idx > 0 
        ? positionToFEN(timeline[idx-1].position, timeline[idx-1].turn, timeline[idx-1].castling, timeline[idx-1].enPassantTarget)
        : rowFenAfter;

      // Evaluation Logic
      let playedEvalStr = '0.00';
      let evalBeforeMove = '0.00';
      let delta = '0.00';
      let winPctStr = '50.0%';

      if (data) {
        const turnOfAnalysis = entry.turn;
        
        // Exact played move evaluation logic (searchmoves)
        const moveUCI = history[idx - 1]?.uci;
        let pEval = null;
        if (moveUCI) {
          if (data?.playedMoveEval) {
             const pme = data.playedMoveEval;
             let val = pme.type === 'cp' ? pme.value / 100 : pme.value;
             if (timeline[idx-1].turn === 'b') val = -val;
             pEval = pme.type === 'mate' ? `#${val}` : (val >= 0 ? '+' : '') + val.toFixed(2);
          } else if (idx > 0 && analysis[idx-1]?.lines) {
             const line = analysis[idx-1].lines.find(l => l.pv.startsWith(moveUCI));
             if (line) {
                let val = line.score.type === 'cp' ? line.score.value / 100 : line.score.value;
                if (timeline[idx-1].turn === 'b') val = -val;
                pEval = line.score.type === 'mate' ? `#${val}` : (val >= 0 ? '+' : '') + val.toFixed(2);
             }
          }
        }
        
        playedEvalStr = pEval || (data.score ? (data.score.type === 'cp' ? (data.score.value/100 * (turnOfAnalysis === 'b' ? -1 : 1)).toFixed(2) : `#${data.score.value}`) : '0.00');

        // Evaluation BEFORE move
        if (idx > 0 && analysis[idx - 1]?.score) {
          const sBefore = analysis[idx - 1].score;
          const tBefore = timeline[idx - 1].turn;
          let vBefore = sBefore.type === 'cp' ? sBefore.value / 100 : sBefore.value;
          if (tBefore === 'b') vBefore = -vBefore;
          evalBeforeMove = sBefore.type === 'mate' ? `#${vBefore}` : (vBefore >= 0 ? '+' : '') + vBefore.toFixed(2);
        }

        // Win Pct
        if (data.score) {
          const s = data.score;
          let v = s.type === 'cp' ? s.value / 100 : s.value;
          if (turnOfAnalysis === 'b') v = -v;
          let winPct;
          if (s.type === 'mate') {
            winPct = v > 0 ? 100 : 0;
          } else {
            // chess.com logistic formula
            winPct = (1 / (1 + Math.pow(10, -v * 100 / 400))) * 100;
          }
          winPctStr = winPct.toFixed(1) + '%';
        }
      }

      const cNum = parseFloat(playedEvalStr.replace('#', '100')) || 0;
      const pNum = parseFloat(evalBeforeMove.replace('#', '100')) || 0;
      delta = (cNum - pNum).toFixed(2);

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

      // Best Moves Alternatives (At Move) - from previous position
      const altData = analysis[targetIdx];
      const alternatives = altData?.lines?.map(l => {
        let lv = l.score.type === 'cp' ? l.score.value / 100 : l.score.value;
        if (timeline[targetIdx].turn === 'b') lv = -lv;
        const lScore = l.score.type === 'mate' ? `#${lv}` : (lv >= 0 ? '+' : '') + lv.toFixed(2);
        return `${l.pv.split(' ')[0]} (${lScore})`;
      }).join('; ') || 'N/A';

      // MultiPV Lines details
      const multiPVDetails = [];
      for (let i = 0; i < 5; i++) {
        const line = altData?.lines?.[i];
        if (line) {
          let lv = line.score.type === 'cp' ? line.score.value / 100 : line.score.value;
          if (timeline[targetIdx].turn === 'b') lv = -lv;
          const lScore = line.score.type === 'mate' ? `#${lv}` : (lv >= 0 ? '+' : '') + lv.toFixed(2);
          multiPVDetails.push(lScore, line.pv);
        } else {
          multiPVDetails.push('N/A', 'N/A');
        }
      }

      const baseInfo = [
        idx === 0 ? 0 : moveNumber,
        idx === 0 ? '-' : (actualTurn === 'w' ? 'White' : 'Black'),
        idx === 0 ? 'Start' : moveData.san,
        idx === 0 ? '-' : moveData.uci,
        playedEvalStr,
        evalBeforeMove,
        delta,
        winPctStr,
        rowFenBefore,
        rowFenAfter,
        pipelineData[targetIdx]?.tables?.t7?.legal_moves?.length || 'N/A',
        alternatives,
        pipe.t11?.captures?.join('; ') || 'None',
        pipe.t11?.sacrifices?.join('; ') || 'None'
      ];

      const pipelineInfo = [
        pipe.t1?.derived?.game_phase || 'N/A',
        pipe.t1?.derived?.tempo || 'N/A',
        pipe.t2?.density || 'N/A',
        pipe.t2?.spatial_dominance?.white || '0',
        pipe.t2?.spatial_dominance?.black || '0',
        pipe.t3?.white || '0',
        pipe.t3?.black || '0',
        pipe.t3?.advantage || '0',
        pipe.t3?.simplification || 'N/A',
        pipe.t4?.hanging?.join('; ') || 'None',
        pipe.t4?.loose?.join('; ') || 'None',
        pipe.t5?.white?.attack_intensity || '0',
        pipe.t5?.white?.exposure || 'N/A',
        pipe.t5?.black?.attack_intensity || '0',
        pipe.t5?.black?.exposure || 'N/A',
        pipe.t5?.white?.mobility || '0',
        pipe.t5?.black?.mobility || '0',
        pipe.t6?.white?.islands || '0',
        pipe.t6?.white?.doubled?.length || '0',
        pipe.t6?.black?.islands || '0',
        pipe.t6?.black?.doubled?.length || '0',
        pipe.t7?.white?.avg_mobility || '0',
        pipe.t7?.black?.avg_mobility || '0',
        pipe.t7?.white?.freedom || 'N/A',
        pipe.t7?.black?.freedom || 'N/A',
        pipe.t8?.white_controlled || '0',
        pipe.t8?.black_controlled || '0',
        pipe.t8?.ratio || '1.0',
        pipe.t9?.pins?.join('; ') || 'None',
        pipe.t9?.forks?.join('; ') || 'None',
        pipe.t13?.endgame_proximity || 'N/A',
        pipe.t15?.white?.practical_risk || 'N/A',
        pipe.t15?.black?.practical_risk || 'N/A',
        pipe.t16?.overall || 'N/A',
        pipe.t16?.winning_plan || 'N/A',
      ];

      return [...baseInfo, ...pipelineInfo, ...multiPVDetails, moveClassification];
    });

    const csvContent = [
      headers.join(','),
      ...dataRows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    navigator.clipboard.writeText(csvContent).then(() => {
      alert('CSV data copied to clipboard!');
    }).catch(err => {
      console.error('Failed to copy CSV: ', err);
      alert('Failed to copy CSV. Check console for details.');
    });
  }, [analysis, timeline, history, pipelineData]);

  const handleExportExcel = useCallback(() => {
    if (analysis.length === 0) {
      alert('No analysis data to export.');
      return;
    }

    const positionToFEN = (pos, t, c, ep) => {
      const rows = [8, 7, 6, 5, 4, 3, 2, 1].map(r => {
        let empty = 0;
        let rowStr = '';
        ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].forEach(f => {
          const p = pos[f + r];
          if (!p) empty++;
          else {
            if (empty > 0) { rowStr += empty; empty = 0; }
            const char = p[1].toLowerCase();
            rowStr += p[0] === 'w' ? char.toUpperCase() : char;
          }
        });
        if (empty > 0) rowStr += empty;
        return rowStr;
      });
      return `${rows.join('/')} ${t} ${c || '-'} ${ep || '-'} 0 1`;
    };

    const headers = [
      'Move Number',
      'Turn',
      'SAN Move',
      'UCI Move',
      'Played Move Evaluation',
      'Evaluation (Before Move)',
      'Move Quality (Delta)',
      'Win % (White)',
      'FEN (Before Move)',
      'FEN (After Move)',
      'Legal Moves (At Move)',
      'Best Move Alternatives (At Move)',
      'Captures',
      'Sacrifices',
      'Game Phase',
      'Tempo',
      'Board Density',
      'White Space Dominance',
      'Black Space Dominance',
      'White Material',
      'Black Material',
      'Material Advantage',
      'Simplification',
      'Hanging Pieces',
      'Loose Pieces',
      'White King Attack Intensity',
      'White King Exposure',
      'Black King Attack Intensity',
      'Black King Exposure',
      'White King Mobility',
      'Black King Mobility',
      'White Pawn Islands',
      'White Doubled Pawns',
      'Black Pawn Islands',
      'Black Doubled Pawns',
      'White Avg Mobility',
      'Black Avg Mobility',
      'White Position Freedom',
      'Black Position Freedom',
      'White Space Controlled',
      'Black Space Controlled',
      'Space Ratio',
      'Pins',
      'Forks',
      'Endgame Proximity',
      'White Practical Risk',
      'Black Practical Risk',
      'Overall Evaluation',
      'Winning Plan',
      'Line 1 Eval',
      'Line 1 Sequence',
      'Line 2 Eval',
      'Line 2 Sequence',
      'Line 3 Eval',
      'Line 3 Sequence',
      'Line 4 Eval',
      'Line 4 Sequence',
      'Line 5 Eval',
      'Line 5 Sequence',
      'Move Classification'
    ];

    const dataRows = timeline.map((entry, idx) => {
      const moveData = history[idx - 1] || { san: 'Starting Position', color: 'w', uci: '-' };
      const moveNumber = Math.floor((idx + 1) / 2);
      const actualTurn = idx === 0 ? 'w' : (history[idx - 1].color);
      
      const data = analysis[idx];
      const prevData = idx > 0 ? analysis[idx - 1] : null;
      const targetIdx = idx > 0 ? idx - 1 : 0;
      const pipe = pipelineData[targetIdx]?.tables || {};

      const rowFenAfter = positionToFEN(entry.position, entry.turn, entry.castling, entry.enPassantTarget);
      const rowFenBefore = idx > 0 
        ? positionToFEN(timeline[idx-1].position, timeline[idx-1].turn, timeline[idx-1].castling, timeline[idx-1].enPassantTarget)
        : rowFenAfter;

      // Evaluation Logic
      let playedEvalStr = '0.00';
      let evalBeforeMove = '0.00';
      let delta = '0.00';
      let winPctStr = '50.0%';

      if (data) {
        const turnOfAnalysis = entry.turn;
        
        // Exact played move evaluation logic (searchmoves)
        const moveUCI = history[idx - 1]?.uci;
        let pEval = null;
        if (moveUCI) {
          if (data?.playedMoveEval) {
             const pme = data.playedMoveEval;
             let val = pme.type === 'cp' ? pme.value / 100 : pme.value;
             if (timeline[idx-1].turn === 'b') val = -val;
             pEval = pme.type === 'mate' ? `#${val}` : (val >= 0 ? '+' : '') + val.toFixed(2);
          } else if (idx > 0 && analysis[idx-1]?.lines) {
             const line = analysis[idx-1].lines.find(l => l.pv.startsWith(moveUCI));
             if (line) {
                let val = line.score.type === 'cp' ? line.score.value / 100 : line.score.value;
                if (timeline[idx-1].turn === 'b') val = -val;
                pEval = line.score.type === 'mate' ? `#${val}` : (val >= 0 ? '+' : '') + val.toFixed(2);
             }
          }
        }
        
        playedEvalStr = pEval || (data.score ? (data.score.type === 'cp' ? (data.score.value/100 * (turnOfAnalysis === 'b' ? -1 : 1)).toFixed(2) : `#${data.score.value}`) : '0.00');

        // Evaluation BEFORE move
        if (idx > 0 && analysis[idx - 1]?.score) {
          const sBefore = analysis[idx - 1].score;
          const tBefore = timeline[idx - 1].turn;
          let vBefore = sBefore.type === 'cp' ? sBefore.value / 100 : sBefore.value;
          if (tBefore === 'b') vBefore = -vBefore;
          evalBeforeMove = sBefore.type === 'mate' ? `#${vBefore}` : (vBefore >= 0 ? '+' : '') + vBefore.toFixed(2);
        }

        // Win Pct
        if (data.score) {
          const s = data.score;
          let v = s.type === 'cp' ? s.value / 100 : s.value;
          if (turnOfAnalysis === 'b') v = -v;
          let winPct;
          if (s.type === 'mate') {
            winPct = v > 0 ? 100 : 0;
          } else {
            // chess.com logistic formula
            winPct = (1 / (1 + Math.pow(10, -v * 100 / 400))) * 100;
          }
          winPctStr = winPct.toFixed(1) + '%';
        }
      }

      const cNum = parseFloat(playedEvalStr.replace('#', '100')) || 0;
      const pNum = parseFloat(evalBeforeMove.replace('#', '100')) || 0;
      delta = (cNum - pNum).toFixed(2);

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

      const altData = analysis[targetIdx];
      const alternatives = altData?.lines?.map(l => {
        let lv = l.score.type === 'cp' ? l.score.value / 100 : l.score.value;
        if (timeline[targetIdx].turn === 'b') lv = -lv;
        const lScore = l.score.type === 'mate' ? `#${lv}` : (lv >= 0 ? '+' : '') + lv.toFixed(2);
        return `${l.pv.split(' ')[0]} (${lScore})`;
      }).join('; ') || 'N/A';

      // MultiPV Lines details
      const multiPVDetails = [];
      for (let i = 0; i < 5; i++) {
        const line = altData?.lines?.[i];
        if (line) {
          let lv = line.score.type === 'cp' ? line.score.value / 100 : line.score.value;
          if (timeline[targetIdx].turn === 'b') lv = -lv;
          const lScore = line.score.type === 'mate' ? `#${lv}` : (lv >= 0 ? '+' : '') + lv.toFixed(2);
          multiPVDetails.push(lScore, line.pv);
        } else {
          multiPVDetails.push('N/A', 'N/A');
        }
      }

      const baseInfo = [
        idx === 0 ? 0 : moveNumber,
        idx === 0 ? '-' : (actualTurn === 'w' ? 'White' : 'Black'),
        idx === 0 ? 'Start' : moveData.san,
        idx === 0 ? '-' : moveData.uci,
        playedEvalStr,
        evalBeforeMove,
        delta,
        winPctStr,
        rowFenBefore,
        rowFenAfter,
        pipelineData[targetIdx]?.tables?.t7?.legal_moves?.length || 'N/A',
        alternatives,
        pipe.t11?.captures?.join('; ') || 'None',
        pipe.t11?.sacrifices?.join('; ') || 'None'
      ];

      const pipelineInfo = [
        pipe.t1?.derived?.game_phase || 'N/A',
        pipe.t1?.derived?.tempo || 'N/A',
        pipe.t2?.density || 'N/A',
        pipe.t2?.spatial_dominance?.white || '0',
        pipe.t2?.spatial_dominance?.black || '0',
        pipe.t3?.white || '0',
        pipe.t3?.black || '0',
        pipe.t3?.advantage || '0',
        pipe.t3?.simplification || 'N/A',
        pipe.t4?.hanging?.join('; ') || 'None',
        pipe.t4?.loose?.join('; ') || 'None',
        pipe.t5?.white?.attack_intensity || '0',
        pipe.t5?.white?.exposure || 'N/A',
        pipe.t5?.black?.attack_intensity || '0',
        pipe.t5?.black?.exposure || 'N/A',
        pipe.t5?.white?.mobility || '0',
        pipe.t5?.black?.mobility || '0',
        pipe.t6?.white?.islands || '0',
        pipe.t6?.white?.doubled?.length || '0',
        pipe.t6?.black?.islands || '0',
        pipe.t6?.black?.doubled?.length || '0',
        pipe.t7?.white?.avg_mobility || '0',
        pipe.t7?.black?.avg_mobility || '0',
        pipe.t7?.white?.freedom || 'N/A',
        pipe.t7?.black?.freedom || 'N/A',
        pipe.t8?.white_controlled || '0',
        pipe.t8?.black_controlled || '0',
        pipe.t8?.ratio || '1.0',
        pipe.t9?.pins?.join('; ') || 'None',
        pipe.t9?.forks?.join('; ') || 'None',
        pipe.t13?.endgame_proximity || 'N/A',
        pipe.t15?.white?.practical_risk || 'N/A',
        pipe.t15?.black?.practical_risk || 'N/A',
        pipe.t16?.overall || 'N/A',
        pipe.t16?.winning_plan || 'N/A',
      ];

      return [...baseInfo, ...pipelineInfo, ...multiPVDetails, moveClassification];
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Chess Analysis");
    XLSX.writeFile(wb, "Chess_Analysis_Report.xlsx");
  }, [analysis, timeline, history, pipelineData]);

  return (
    <div className="flex flex-col min-h-screen font-sans p-4 lg:p-6 bg-white overflow-x-hidden">
      {/* Top Section: Matches ChessBoardPage.jsx exactly for sizing and layout */}
      <div className="h-[calc(100vh-48px)] min-h-[700px] flex flex-col shrink-0">
        <Header 
          onCopyCSV={handleCopyCSV} 
          showCopyCSV={true} 
          onExportExcel={handleExportExcel}
          analysisProgress={analysisProgress}
        />
        <main className="max-w-[1600px] mx-auto w-full flex gap-6 flex-1 min-h-0 mt-4 justify-between">
          <LeftSidebar 
            history={history} 
            navIndex={navIndex} 
            setNavIndex={setNavIndex} 
            timeline={timeline} 
            resetBoard={resetBoard} 
            loadPGN={loadPGN}
          />
          <section className="flex-1 flex flex-col items-center justify-center min-w-0">
            <GameControls 
              turn={turn} 
              whiteAI={whiteAI} 
              setWhiteAI={setWhiteAI} 
              blackAI={blackAI} 
              setBlackAI={setBlackAI} 
              orientation={orientation} 
              setOrientation={setOrientation} 
            />
            <div className="board-and-eval" ref={boardContainerRef}>
              <EvaluationBar 
                percent={evalPercent} 
                display={displayScore} 
                orientation={orientation} 
              />
              <div className="chessboard-wrapper">
                <Chessboard
                  id="MainBoard"
                  boardWidth={boardWidth}
                  position={position}
                  onPieceDrop={onPieceDrop}
                  onSquareClick={onSquareClick}
                  boardOrientation={orientation}
                  customDarkSquareStyle={{ backgroundColor: '#769656' }}
                  customLightSquareStyle={{ backgroundColor: '#eeeed2' }}
                  customSquareStyles={{
                    ...targets.reduce((acc, sq) => ({ ...acc, [sq]: { background: 'rgba(255, 255, 0, 0.4)' } }), {}),
                    ...(selected && { [selected]: { background: 'rgba(255, 255, 0, 0.4)' } })
                  }}
                />
              </div>
            </div>
            <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mt-6">
              Click to select and move. Drag a piece anywhere. Right-click twice to draw an arrow.
            </p>
          </section>
          <RightSidebar 
            analysis={analysis} 
            navIndex={navIndex} 
            turn={currentTurn} 
            timeline={timeline}
          />
        </main>
      </div>

      {/* Bottom Section: Scrollable Requirement Table */}
      <div className="max-w-[1600px] mx-auto w-full mt-20 mb-10 px-4 lg:px-6">
        <DataPipelineTable 
          fen={currentFEN} 
          fenAtMove={fenAtMove}
          currentMove={currentMove}
          bestMove={bestMove}
          winPercent={winPercent}
          displayScore={displayScore}
          bestMovesList={bestMovesList}
          prevEval={prevEval}
          playedMoveEval={playedMoveEval}
          legalMovesCount={legalMovesCount}
          pipelineData={pipelineData[navIndex]}
        />
      </div>
    </div>
  );
};

export default AnalyzePage;
