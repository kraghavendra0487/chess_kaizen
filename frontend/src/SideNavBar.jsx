import React from 'react';
import { NavLink } from 'react-router-dom';

const SideNavBar = () => {
  return (
    <aside className="w-64 bg-slate-900 text-white flex flex-col p-4">
      <div className="flex items-center gap-4 mb-10">
        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
          <i className="fas fa-chess-knight text-xl"></i>
        </div>
        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Grandmaster View</p>
      </div>
      <nav className="flex flex-col gap-2">
        <NavLink 
          to="/"
          className={({ isActive }) => 
            `flex items-center gap-3 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
              isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'
            }`
          }
        >
          <i className="fas fa-chess-board"></i>
          <span>Chess Board</span>
        </NavLink>
        <NavLink 
          to="/analyze"
          className={({ isActive }) => 
            `flex items-center gap-3 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
              isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'
            }`
          }
        >
          <i className="fas fa-chart-pie"></i>
          <span>Analyze</span>
        </NavLink>
      </nav>
    </aside>
  );
};

export default SideNavBar;
