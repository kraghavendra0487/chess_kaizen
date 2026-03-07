import React from 'react';

const Header = ({ onCopyCSV, showCopyCSV = false, onExportExcel, analysisProgress }) => {
  return (
    <header className="max-w-[1600px] mx-auto w-full mb-4 flex justify-between items-center shrink-0">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
          <i className="fas fa-chess-knight text-xl"></i>
        </div>
        <div>
          <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest hidden sm:block">Grandmaster View</p>
          {analysisProgress !== undefined && (
            <div className="flex items-center gap-2 mt-0.5">
              <div className="w-20 h-1 bg-slate-100 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${analysisProgress === 100 ? 'bg-emerald-500' : 'bg-indigo-500 animate-pulse'}`}
                  style={{ width: `${analysisProgress}%` }}
                ></div>
              </div>
              <span className="text-[9px] font-bold text-slate-500">{analysisProgress}% Analyzed</span>
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <button className="bg-white border border-slate-200 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50">PGN Database</button>
        {showCopyCSV && (
          <button 
            onClick={onCopyCSV}
            className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition flex items-center gap-2"
          >
            <i className="fas fa-copy"></i> Copy CSV
          </button>
        )}
        <button 
          onClick={onExportExcel}
          className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition"
        >
          Export Analysis
        </button>
      </div>
    </header>
  );
};

export default Header;
