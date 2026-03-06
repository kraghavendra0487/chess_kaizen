import React from 'react';

const GameControls = ({ turn, whiteAI, setWhiteAI, blackAI, setBlackAI, orientation, setOrientation, showAI = true }) => {
  return (
    <div className="flex items-center gap-6 mb-6 shrink-0">
      {showAI && (
        <div className="flex items-center gap-3 bg-white p-2 px-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="bg-slate-900 text-white px-2 py-0.5 rounded text-[10px] font-black uppercase">AI</span>
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer">
            <input type="checkbox" checked={whiteAI} onChange={e => setWhiteAI(e.target.checked)} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /> White AI
          </label>
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer">
            <input type="checkbox" checked={blackAI} onChange={e => setBlackAI(e.target.checked)} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /> Black AI
          </label>
        </div>
      )}
      <button className="bg-slate-900 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-slate-800 shadow-md transition" onClick={() => setOrientation(o => o === 'white' ? 'black' : 'white')}>
        Flip Board
      </button>
      <div className="flex items-center gap-2 text-[11px] font-bold px-4 py-2 bg-white border border-slate-200 rounded-lg shadow-sm">
        <span className="text-slate-400 uppercase tracking-tighter">Turn:</span>
        <span className="text-slate-900 uppercase">{turn === 'w' ? 'White' : 'Black'}</span>
      </div>
    </div>
  );
};

export default GameControls;
