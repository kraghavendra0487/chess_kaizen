import React, { useState, useEffect } from 'react';

const DataPipelineTable = ({ 
  fen, 
  fenAtMove,
  currentMove, 
  bestMove, 
  winPercent, 
  displayScore,
  bestMovesList,
  prevEval,
  playedMoveEval,
  legalMovesCount,
  pipelineData: initialPipelineData
}) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (initialPipelineData) {
      setData(initialPipelineData);
      setLoading(false);
      return;
    }
    
    if (!fen) return;
    
    setLoading(true);
    setError(null);
    
    fetch('http://localhost:5000/ai/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen })
    })
    .then(res => {
      if (!res.ok) throw new Error('Failed to fetch pipeline data');
      return res.json();
    })
    .then(json => {
      setData(json);
      setLoading(false);
    })
    .catch(err => {
      console.error(err);
      setError(err.message);
      setLoading(false);
    });
  }, [fen, initialPipelineData]);

  const { tables } = data || {};

  return (
    <div className="mt-8 w-full max-w-[1200px] overflow-x-auto bg-white border border-slate-200 rounded-lg p-6 shadow-xl relative min-h-[400px]">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
          <span className="text-emerald-600">♟</span> Chess Data Pipeline Requirements (Derived)
        </h2>
        {loading && (
          <div className="flex items-center gap-2 text-emerald-600 text-xs font-bold animate-pulse bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
            <div className="w-2 h-2 bg-emerald-600 rounded-full"></div>
            Analyzing position...
          </div>
        )}
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-lg text-red-600 text-sm">
          <h3 className="font-bold mb-1">Pipeline Error</h3>
          <p>{error}</p>
        </div>
      )}

      {!tables && !loading ? (
        <div className="p-10 text-center text-slate-400 italic">Select a move to see pipeline data</div>
      ) : (
        <div className={loading ? "opacity-50 pointer-events-none transition-opacity duration-200" : "transition-opacity duration-200"}>
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                <th className="py-3 px-4">Metric</th>
                <th className="py-3 px-4">Value / Extraction</th>
              </tr>
            </thead>
            <tbody className="text-slate-700 divide-y divide-slate-100">
          {/* TOP SECTION: LIVE MOVE DATA */}
          <tr className="bg-emerald-50/30">
            <td className="py-3 px-4 font-bold text-emerald-700">Move Played</td>
            <td className="py-3 px-4">
              <div className="flex flex-col gap-1">
                <span className="font-mono font-bold text-slate-900">{currentMove ? currentMove.san : 'Starting Position'}</span>
                {currentMove && currentMove.uci && (
                  <span className="text-[10px] text-slate-500 font-mono italic" title="Universal Chess Interface coordinates">UCI: {currentMove.uci}</span>
                )}
              </div>
            </td>
          </tr>
          <tr className="bg-emerald-50/30">
                <td className="py-3 px-4 font-bold text-emerald-700">Played Move Evaluation</td>
                <td className="py-3 px-4 font-mono font-bold text-slate-900">
                  {playedMoveEval || displayScore?.text || '0.00'}
                </td>
              </tr>
              <tr className="bg-emerald-50/30">
                <td className="py-3 px-4 font-bold text-emerald-700">Evaluation (Before Move)</td>
                <td className="py-3 px-4 font-mono font-bold text-slate-500">
                  {prevEval || '0.00'}
                </td>
              </tr>
              <tr className="bg-emerald-50/30">
                <td className="py-3 px-4 font-bold text-emerald-700">Move Quality (Delta)</td>
                <td className="py-3 px-4 font-mono font-bold">
                  {(() => {
                    const current = parseFloat(playedMoveEval || displayScore?.text || "0.00");
                    const prev = parseFloat(prevEval || "0.00");
                    const diff = (current - prev).toFixed(2);
                    const isPositive = parseFloat(diff) >= 0;
                    return (
                      <span className={isPositive ? 'text-emerald-600' : 'text-rose-600'}>
                        {isPositive ? '+' : ''}{diff} {isPositive ? '↑' : '↓'}
                      </span>
                    );
                  })()}
                </td>
              </tr>
          <tr className="bg-emerald-50/30">
            <td className="py-3 px-4 font-bold text-emerald-700">Win Probability (White)</td>
            <td className="py-3 px-4">
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold text-slate-900">{winPercent?.toFixed(1)}%</span>
                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden max-w-[100px]">
                  <div 
                    className="h-full bg-emerald-500 transition-all duration-500" 
                    style={{ width: `${winPercent}%` }}
                  ></div>
                </div>
              </div>
            </td>
          </tr>
          <tr className="bg-emerald-50/30">
            <td className="py-3 px-4 font-bold text-emerald-700">Hypothetical Alternatives (At Move)</td>
            <td className="py-3 px-4">
              <div className="flex flex-wrap gap-2">
                {bestMovesList && bestMovesList.length > 0 ? (
                  bestMovesList.map((bm, i) => (
                    <div key={i} className="flex flex-col items-center bg-indigo-50 px-2 py-1 rounded border border-indigo-100 shadow-sm min-w-[80px]">
                      <span className="font-mono font-bold text-indigo-700 text-xs">{bm.move}</span>
                      <span className="font-mono text-[10px] text-indigo-500">{bm.score}</span>
                    </div>
                  ))
                ) : (
                  <span className="text-slate-400 italic text-xs">Analyzing alternatives...</span>
                )}
              </div>
              <p className="text-[9px] text-slate-400 mt-2 italic">Shows the evaluation if you had played these moves instead.</p>
            </td>
          </tr>
          <tr className="bg-emerald-50/30">
            <td className="py-3 px-4 font-bold text-emerald-700">FEN (Before Move)</td>
            <td className="py-3 px-4 font-mono text-[10px] text-slate-400 break-all select-all cursor-pointer hover:text-slate-600 transition-colors" title="FEN of the position BEFORE the move was played">
              {fenAtMove}
            </td>
          </tr>
          <tr className="bg-emerald-50/30">
            <td className="py-3 px-4 font-bold text-emerald-700">FEN (After Move)</td>
            <td className="py-3 px-4 font-mono text-[10px] text-slate-500 break-all select-all cursor-pointer hover:text-slate-800 transition-colors" title="FEN of the position AFTER the move was played">
              {fen}
            </td>
          </tr>
          <tr className="bg-emerald-50/30 border-b-2 border-emerald-100">
            <td className="py-3 px-4 font-bold text-emerald-700">Legal Moves (At Move)</td>
            <td className="py-3 px-4 font-mono font-bold text-slate-900">
              {legalMovesCount}
            </td>
          </tr>

          {/* TABLE 1: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600 w-1/3">Game Phase</td>
                <td className="py-3 px-4">{tables?.t1?.derived?.game_phase || 'N/A'}</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Tempo / Initiative</td>
                <td className="py-3 px-4">{tables?.t1?.derived?.tempo || 'N/A'}</td>
              </tr>

              {/* TABLE 2: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Board Density</td>
                <td className="py-3 px-4">{tables?.t2?.density ?? 'N/A'} (Occ: {tables?.t2?.occupied_count ?? 0}, Empty: {tables?.t2?.empty_count ?? 0})</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Spatial Dominance</td>
                <td className="py-3 px-4">W: {tables?.t2?.spatial_dominance?.white ?? 0} sq, B: {tables?.t2?.spatial_dominance?.black ?? 0} sq</td>
              </tr>

              {/* TABLE 3: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Material Balance</td>
                <td className="py-3 px-4">
                  W: {tables?.t3?.white ?? 0}, B: {tables?.t3?.black ?? 0} (Adv: {tables?.t3?.advantage ?? 0})
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Simplification Level</td>
                <td className="py-3 px-4">{tables?.t3?.simplification || 'N/A'}</td>
              </tr>

              {/* TABLE 4: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Hanging Pieces</td>
                <td className="py-3 px-4">
                  {tables?.t4?.hanging?.length > 0 ? tables.t4.hanging.join(', ') : 'None'}
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Loose Pieces</td>
                <td className="py-3 px-4">
                  {tables?.t4?.loose?.length > 0 ? tables.t4.loose.join(', ') : 'None'}
                </td>
              </tr>

              {/* TABLE 5: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">King Safety (Intensity)</td>
                <td className="py-3 px-4">
                  W: {tables?.t5?.white?.attack_intensity ?? 0} (Exp: {tables?.t5?.white?.exposure || 'N/A'}), 
                  B: {tables?.t5?.black?.attack_intensity ?? 0} (Exp: {tables?.t5?.black?.exposure || 'N/A'})
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">King Mobility</td>
                <td className="py-3 px-4">W: {tables?.t5?.white?.mobility ?? 0} sq, B: {tables?.t5?.black?.mobility ?? 0} sq</td>
              </tr>

              {/* TABLE 6: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Pawn Structure</td>
                <td className="py-3 px-4">
                  W: {tables?.t6?.white?.islands ?? 0} islands, {tables?.t6?.white?.doubled?.length ?? 0} doubled, 
                  B: {tables?.t6?.black?.islands ?? 0} islands, {tables?.t6?.black?.doubled?.length ?? 0} doubled
                </td>
              </tr>

              {/* TABLE 7: DERIVED */}
          <tr>
            <td className="py-3 px-4 font-medium text-emerald-600">Average Mobility</td>
            <td className="py-3 px-4">W: {tables?.t7?.white?.avg_mobility ?? 0}, B: {tables?.t7?.black?.avg_mobility ?? 0}</td>
          </tr>
          <tr>
            <td className="py-3 px-4 font-medium text-emerald-600">Position Freedom</td>
            <td className="py-3 px-4">W: {tables?.t7?.white?.freedom || 'N/A'}, B: {tables?.t7?.black?.freedom || 'N/A'}</td>
          </tr>

          {/* TABLE 8: DERIVED */}
          <tr>
            <td className="py-3 px-4 font-medium text-emerald-600">Space Control</td>
            <td className="py-3 px-4">W: {tables?.t8?.white_controlled ?? 0} sq, B: {tables?.t8?.black_controlled ?? 0} sq (Ratio: {tables?.t8?.ratio ?? 1.0})</td>
          </tr>

          {/* TABLE 9: DERIVED */}
          <tr>
            <td className="py-3 px-4 font-medium text-emerald-600">Tactical Patterns</td>
            <td className="py-3 px-4">
              Pins: {tables?.t9?.pins?.length > 0 ? tables.t9.pins.join(', ') : 'None'}, 
              Forks: {tables?.t9?.forks?.length > 0 ? tables.t9.forks.join(', ') : 'None'}
            </td>
          </tr>

          {/* TABLE 11: DERIVED */}
          <tr>
            <td className="py-3 px-4 font-medium text-emerald-600">Capture & Sac Detection</td>
            <td className="py-3 px-4">
              <div className="flex flex-col gap-1">
                <div className="text-xs">
                  <span className="font-bold">Captures:</span> {tables?.t11?.captures?.length > 0 ? tables.t11.captures.join('; ') : 'None'}
                </div>
                {tables?.t11?.sacrifices?.length > 0 && (
                  <div className="text-xs text-rose-600 font-bold">
                    <span>Sacrifices:</span> {tables.t11.sacrifices.join('; ')}
                  </div>
                )}
              </div>
            </td>
          </tr>

          {/* TABLE 13: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Endgame Proximity</td>
                <td className="py-3 px-4">{tables?.t13?.endgame_proximity || 'N/A'}</td>
              </tr>

              {/* TABLE 15: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Practical Risk</td>
                <td className="py-3 px-4">W: {tables?.t15?.white?.practical_risk || 'N/A'}, B: {tables?.t15?.black?.practical_risk || 'N/A'}</td>
              </tr>

              {/* TABLE 16: DERIVED */}
              <tr>
                <td className="py-3 px-4 font-medium text-emerald-600">Strategic Synthesis</td>
                <td className="py-3 px-4">{tables?.t16?.overall || 'N/A'} - Plan: {tables?.t16?.winning_plan || 'N/A'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default DataPipelineTable;
