import React, { useMemo } from 'react';

const EvaluationGraph = ({ analysis, timeline, navIndex }) => {
  const getPercent = (data, t) => {
    if (!data || !data.score) return 50;
    const s = data.score;
    let v = s.type === 'cp' ? (s.value / 100) : s.value;
    if (t === 'b') v = -v;
    if (s.type === 'mate') {
      if (v > 0) return 100;
      else if (v < 0) return 0;
      else {
        // v is 0, which means Mate in 0. The side to move (t) has lost.
        // If it's Black's turn to move (t === 'b') and they are mated, White won (100%).
        // If it's White's turn to move (t === 'w') and they are mated, Black won (0%).
        return t === 'b' ? 100 : 0;
      }
    }
    if (v >= 8) return 100;
    else if (v >= 4) return 90 + ((v - 4) / 4) * 10;
    else if (v >= 0) return 50 + (v / 4) * 40;
    else if (v >= -4) return 10 + ((v + 4) / 4) * 40;
    else if (v >= -8) return 0 + ((v + 8) / 4) * 10;
    return 0;
  };

  const points = useMemo(() => {
    // Only include points that have valid analysis data to ensure the graph 
    // ends at the last analyzed move.
    const validPoints = [];
    for (let i = 0; i < analysis.length; i++) {
      const data = analysis[i];
      if (!data || !data.score) break; // Stop at the first unanalyzed move

      const t = timeline[i]?.turn;
      const p = getPercent(data, t);
      
      const s = data.score;
      let v = s.type === 'cp' ? (s.value / 100) : s.value;
      if (t === 'b') v = -v; // Convert to White's perspective

      const scoreText = s.type === 'mate' ? `M${Math.abs(v)}` : (v >= 0 ? '+' : '-') + (Math.floor(Math.abs(v) * 10) / 10).toFixed(1);

      validPoints.push({ p, scoreText, originalIndex: i });
    }
    return validPoints;
  }, [analysis, timeline]);

  if (points.length < 2) {
    return (
      <div className="h-24 flex items-center justify-center text-[10px] font-bold text-slate-300 uppercase tracking-widest border-2 border-dashed border-slate-200 rounded-xl">
        Waiting for analysis...
      </div>
    );
  }

  const width = 280;
  const height = 80;
  const drawWidth = width;
  const drawHeight = height;
  
  // Ensure we don't divide by zero if only one point exists
  const step = points.length > 1 ? drawWidth / (points.length - 1) : 0;
  
  const dLine = points.map((pt, i) => {
    const x = i * step;
    const y = drawHeight - (pt.p / 100) * drawHeight;
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  // Ensure marker is positioned relative to the moves currently shown in the graph.
  // If the current move isn't analyzed yet, we place it at the far right edge 
  // since it would be the next point in the sequence.
  const currentPtIndex = points.findIndex(pt => pt.originalIndex === navIndex);
  const markerX = currentPtIndex !== -1 
    ? currentPtIndex * step 
    : (navIndex >= points.length ? drawWidth : (navIndex / (points.length - 1)) * drawWidth);
  
  const currentPt = currentPtIndex !== -1 ? points[currentPtIndex] : { scoreText: '...', p: 50 };
  const markerY = drawHeight - (currentPt.p / 100) * drawHeight;

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center text-[9px] font-black uppercase text-slate-400 tracking-tighter">
        <span className="flex items-center gap-1.5"><i className="fas fa-chart-bar text-indigo-400"></i> Evaluation History</span>
        <span>{points.length} Moves</span>
      </div>
      <div className="relative bg-[#262421] rounded-lg overflow-hidden border border-slate-800 shadow-xl group">
        <svg 
          viewBox={`0 0 ${width} ${height}`} 
          className="w-full h-20 overflow-visible"
          preserveAspectRatio="none"
        >
          <path 
            d={`${dLine} L ${width} ${height} L 0 ${height} Z`} 
            fill="#ffffff" 
            opacity="1"
          />
          
          <line x1="0" y1={height/2} x2={width} y2={height/2} stroke="#999" strokeWidth="1" opacity="0.5" />

          <line x1={markerX} y1="0" x2={markerX} y2={height} stroke="#6366f1" strokeWidth="1.5" />
          
          <g transform={`translate(${Math.min(width - 45, Math.max(5, markerX - 20))}, ${Math.max(10, markerY - 30)})`}>
            <rect width="40" height="20" rx="4" fill="white" stroke="#ccc" strokeWidth="1" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.2))" />
            <text x="20" y="14" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#333">{currentPt.scoreText}</text>
            <path d="M 16 20 L 20 25 L 24 20" fill="white" stroke="#ccc" strokeWidth="1" />
          </g>
        </svg>
      </div>
    </div>
  );
};

export default EvaluationGraph;
