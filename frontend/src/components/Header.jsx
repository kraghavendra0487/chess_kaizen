import React from 'react';

const Header = () => {
  return (
    <header className="max-w-[1600px] mx-auto w-full mb-4 flex justify-between items-center shrink-0">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
          <i className="fas fa-chess-knight text-xl"></i>
        </div>
        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest hidden sm:block">Grandmaster View</p>
      </div>
      <div className="flex gap-2">
        <button className="bg-white border border-slate-200 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50">PGN Database</button>
        <button className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700">Export Analysis</button>
      </div>
    </header>
  );
};

export default Header;
