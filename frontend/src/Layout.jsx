import React from 'react';
import { Outlet } from 'react-router-dom';
import SideNavBar from './SideNavBar';

const Layout = () => {
  return (
    <div className="flex h-screen bg-slate-100">
      <SideNavBar />
      <main className="flex-1 flex flex-col overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
