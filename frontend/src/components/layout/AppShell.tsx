import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-ivory-50 text-charcoal-900 flex flex-col lg:flex-row">
      <Sidebar
        isOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col lg:pl-60 min-w-0">
        <Header onOpenMobileMenu={() => setMobileSidebarOpen(true)} />
        <main className="flex-1 px-5 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10 max-w-6xl w-full mx-auto">
          <div className="animate-editorial-in">{children}</div>
        </main>
      </div>
    </div>
  );
};
