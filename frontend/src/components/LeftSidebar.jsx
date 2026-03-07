import React, { useMemo, useState } from 'react';

const LeftSidebar = ({ history, navIndex, setNavIndex, timeline, resetBoard, loadPGN }) => {
  const [pgnInput, setPgnInput] = useState('');
  const [showPgnInput, setShowPgnInput] = useState(false);

  const movePairs = useMemo(() => {
    const res = [];
    for (let i = 0; i < history.length; i += 2) {
      res.push({
        num: Math.floor(i / 2) + 1,
        w: history[i]?.san,
        b: history[i + 1]?.san
      });
    }
    return res;
  }, [history]);

  const handleLoadPgn = () => {
    if (loadPGN(pgnInput)) {
      setPgnInput('');
      setShowPgnInput(false);
    } else {
      alert('Invalid or empty PGN. Please check the format and try again.');
    }
  };

  return (
    <aside className="w-64 flex flex-col gap-4 shrink-0 h-full">
      <div className="bg-white border border-slate-200 rounded-2xl flex-1 flex flex-col overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <h2 className="font-bold text-[10px] uppercase tracking-widest text-slate-400">Move History</h2>
          <button 
            className="text-slate-400 hover:text-indigo-600 transition-colors"
            onClick={() => setShowPgnInput(!showPgnInput)}
            title="Import PGN"
          >
            <i className="fas fa-file-import text-xs"></i>
          </button>
        </div>

        {showPgnInput && (
          <div className="p-3 bg-slate-50 border-b border-slate-100 flex flex-col gap-2">
            <textarea
              className="w-full h-24 p-2 text-[10px] font-mono border border-slate-200 rounded-lg focus:ring-1 focus:ring-indigo-500 outline-none bg-white"
              placeholder="Paste PGN here..."
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
            />
            <div className="flex gap-2">
              <button 
                className="flex-1 bg-indigo-600 text-white py-1.5 rounded-lg text-[10px] font-bold hover:bg-indigo-700 transition shadow-sm"
                onClick={handleLoadPgn}
              >
                Load Game
              </button>
              <button 
                className="px-3 bg-white border border-slate-200 text-slate-400 py-1.5 rounded-lg text-[10px] font-bold hover:bg-slate-50 transition"
                onClick={() => setShowPgnInput(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-3 space-y-1 custom-scrollbar">
          {movePairs.map((pair, i) => (
            <div key={i} className="grid grid-cols-[25px_1fr_1fr] gap-2 items-center text-sm">
              <span className="text-[10px] text-slate-300 font-bold">{pair.num}.</span>
              <div className={`move-pill ${navIndex === i * 2 + 1 ? 'active' : 'hover:bg-slate-50'}`} onClick={() => setNavIndex(i * 2 + 1)}>{pair.w}</div>
              {pair.b && <div className={`move-pill ${navIndex === i * 2 + 2 ? 'active' : 'hover:bg-slate-50'}`} onClick={() => setNavIndex(i * 2 + 2)}>{pair.b}</div>}
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-slate-100 grid grid-cols-4 gap-1">
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(0)}><i className="fas fa-fast-backward"></i></button>
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(Math.max(0, navIndex - 1))}><i className="fas fa-chevron-left"></i></button>
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(Math.min(timeline.length - 1, navIndex + 1))}><i className="fas fa-chevron-right"></i></button>
          <button className="p-2 text-slate-400 hover:text-indigo-600" onClick={() => setNavIndex(timeline.length - 1)}><i className="fas fa-fast-forward"></i></button>
        </div>
      </div>
      <button className="bg-slate-900 text-white py-3 rounded-xl text-xs font-bold hover:bg-black transition shadow-lg" onClick={resetBoard}>Reset Game</button>
    </aside>
  );
};

export default LeftSidebar;
