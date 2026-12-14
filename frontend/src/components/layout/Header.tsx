import React from 'react';
import { useApp } from '../../context/AppContext';
import { Menu } from 'lucide-react';
import { ResuLensMark } from './Sidebar';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const { currentTab, setCurrentTab } = useApp();

  const getSectionLabel = () => {
    switch (currentTab) {
      case 'dashboard':
        return 'Workspace / Dashboard';
      case 'analyze':
        return 'Workspace / Analyze Resume';
      case 'history':
        return 'Workspace / Analysis History';
      case 'history-session':
        return 'Workspace / History Session';
      case 'screening':
        return 'Workspace / Bulk Results';
      case 'candidate-detail':
        return 'Workspace / Candidate Report';
      case 'about':
        return 'Platform / About ResuLens';
      default:
        return 'ResuLens';
    }
  };

  return (
    <header className="h-14 lg:hidden bg-[#F3F0E6] border-b border-ivory-200 px-4 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="p-1.5 -ml-1 rounded-md text-charcoal-700 hover:bg-ivory-200/70"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('dashboard')}
          className="flex items-center gap-2 min-w-0"
        >
          <ResuLensMark className="w-5 h-5 shrink-0" />
          <span className="font-serif text-lg font-medium text-charcoal-900 truncate">
            ResuLens
          </span>
        </button>
      </div>

      <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-500 truncate ml-2">
        {getSectionLabel()}
      </span>
    </header>
  );
};
