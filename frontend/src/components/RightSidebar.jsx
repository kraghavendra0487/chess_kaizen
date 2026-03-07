import React, { useMemo, useRef } from 'react';
import EvaluationGraph from './EvaluationGraph';

const RightSidebar = ({ analysis, navIndex, turn, timeline }) => {
  const lastData = useRef({ analysis: null, turn: 'w' });
  
  // Only update lastData if we have valid analysis WITH lines for the current navIndex
  // This prevents flickering or showing empty states when jumping through history
  const currentAnalysis = analysis[navIndex];
  if (currentAnalysis && currentAnalysis.score) {
    lastData.current = { analysis: currentAnalysis, turn };
  }
  
  const cur = lastData.current.analysis;
  const analysisTurn = lastData.current.turn;

  const { scoreText, advantage, depth } = useMemo(() => {
    if (!cur || !cur.score) {
      return { scoreText: '+0.00', advantage: { text: 'Equal', color: 'text-slate-500' }, depth: 0 };
    }
    const s = cur.score;
    const d = cur.depth || 0;
    
    let v;
    if (s.type === 'cp') {
      v = s.value / 100;
      if (analysisTurn === 'b') v = -v; // Flip only for cp
    } else { // 'mate'
      v = s.value; // Assume it's already from White's perspective
    }

    const scoreText = s.type === 'cp' 
        ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
        : `#${v}`;
    
    let whiteWinPct;
    if (s.type === 'mate') {
      if (v > 0) whiteWinPct = 100;
      else if (v < 0) whiteWinPct = 0;
      else whiteWinPct = analysisTurn === 'w' ? 0 : 100;
    } else {
      if (v >= 8) whiteWinPct = 100;
      else if (v >= 4) whiteWinPct = 90 + ((v - 4) / 4) * 10;
      else if (v >= 0) whiteWinPct = 50 + (v / 4) * 40;
      else if (v >= -4) whiteWinPct = 10 + ((v + 4) / 4) * 40;
      else if (v >= -8) whiteWinPct = 0 + ((v + 8) / 4) * 10;
      else whiteWinPct = 0;
    }

    const winPct = Math.max(whiteWinPct, 100 - whiteWinPct);
    const leadingSide = whiteWinPct >= 50 ? 'White' : 'Black';

    let advantage;
    if (s.type === 'mate') {
        advantage = { text: `${winPct.toFixed(1)}% Win`, color: v > 0 ? 'text-emerald-500' : 'text-red-500' };
    } else if (Math.abs(v) < 0.2) {
        advantage = { text: 'Equal', color: 'text-slate-500' };
    } else {
        advantage = { text: `${winPct.toFixed(1)}% Win`, color: v >= 0 ? 'text-emerald-500' : 'text-red-500' };
    }

    return { scoreText, advantage, depth: d };
  }, [cur, analysisTurn]);

  return (
    <aside className="w-80 flex flex-col gap-4 shrink-0 h-full">
      <div className="bg-white border border-slate-200 rounded-2xl flex-1 flex flex-col overflow-hidden shadow-sm">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h2 className="font-bold text-[10px] tracking-widest uppercase flex items-center gap-2">
            <i className="fas fa-microchip"></i> Stockfish 16.1
          </h2>
          <span className="text-[9px] font-bold opacity-70">Depth {depth > 0 ? depth : '...'}</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 custom-scrollbar">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
            <span className="text-4xl font-black text-slate-900 tracking-tight">{scoreText}</span>
            <span className={`text-[10px] font-bold ${advantage.color} uppercase`}>{advantage.text}</span>
          </div>
          <div className="space-y-2">
            {cur && cur.lines && cur.lines.length > 0 ? (
              cur.lines.map((line, i) => {
                let lv = line.score.type === 'cp' ? (line.score.value / 100) : line.score.value;
                if (analysisTurn === 'b') lv = -lv;
                const formattedScore = line.score.type === 'cp' 
                  ? `${lv >= 0 ? '+' : ''}${lv.toFixed(2)}`
                  : `#${lv}`;

                return (
                  <div key={i} className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 flex justify-between items-center group cursor-pointer hover:bg-indigo-100 transition">
                    <span className="text-[10px] font-black text-indigo-600 bg-white px-2 py-0.5 rounded shadow-sm">
                      {formattedScore}
                    </span>
                    <span className="text-[10px] font-mono text-indigo-900/60 truncate ml-3">{line.pv}</span>
                  </div>
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center py-10 opacity-40">
                <i className="fas fa-spinner fa-spin text-2xl mb-2 text-indigo-600"></i>
                <p className="text-[10px] font-bold uppercase tracking-widest">Calculating Lines...</p>
              </div>
            )}
          </div>
        </div>
        <div className="p-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <EvaluationGraph analysis={analysis} timeline={timeline} navIndex={navIndex} />
        </div>
      </div>
    </aside>
  );
};

export default RightSidebar;
