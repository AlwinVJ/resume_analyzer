import React from 'react';
import { useApp, NavigationTab } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { Info } from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile?: () => void;
}

export const ResuLensMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={cn('w-6 h-6 text-forest-800', className)}
    aria-hidden="true"
  >
    <circle cx="12.5" cy="12.5" r="7.5" stroke="currentColor" strokeWidth="1.9" />
    <path d="M9.5 10.75H15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M9.5 13.75H13.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M18 18L24 24" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onCloseMobile }) => {
  const { currentTab, setCurrentTab, setSelectedMatchResult } = useApp();

  const navItems: { id: NavigationTab; num: string; label: string }[] = [
    { id: 'dashboard', num: '01', label: 'Dashboard' },
    { id: 'analyze', num: '02', label: 'Analyze Resume' },
    { id: 'history', num: '03', label: 'Analysis History' },
    { id: 'screening', num: '04', label: 'Bulk Results' },
  ];

  const handleNavClick = (tab: NavigationTab) => {
    if (tab === 'analyze') {
      setSelectedMatchResult(null);
    }
    setCurrentTab(tab);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-charcoal-900/30 backdrop-blur-[1px] z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={cn(
          'fixed top-0 bottom-0 left-0 z-50 w-60 bg-[#F3F0E6] border-r border-ivory-200 flex flex-col justify-between transition-transform duration-200 ease-out lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div>
          {/* Brand Header */}
          <div className="px-5 pt-6 pb-5 border-b border-ivory-200/80">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-start gap-2.5 text-left group w-full"
            >
              <ResuLensMark className="w-6 h-6 mt-0.5 shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <div className="min-w-0">
                <span className="font-serif text-xl font-medium text-charcoal-900 tracking-tight block leading-none">
                  ResuLens
                </span>
                <span className="text-[11px] text-charcoal-500 mt-1 block leading-tight">
                  See Beyond the Resume.
                </span>
              </div>
            </button>
          </div>

          {/* Workspace Navigation */}
          <nav className="px-3 py-5 space-y-1" aria-label="Main navigation">
            <div className="px-2.5 pb-2.5 text-[10px] font-mono font-medium text-charcoal-400 uppercase tracking-[0.14em]">
              Workspace
            </div>
            {navItems.map((item) => {
              const isActive =
                item.id === 'history'
                  ? currentTab === 'history' || currentTab === 'history-session'
                  : item.id === 'screening'
                  ? currentTab === 'screening' || currentTab === 'candidate-detail'
                  : currentTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-[13px] transition-colors text-left select-none',
                    isActive
                      ? 'bg-sage-100 text-forest-800 font-semibold'
                      : 'text-charcoal-700 hover:bg-ivory-200/55 hover:text-charcoal-900 font-normal'
                  )}
                >
                  <span
                    className={cn(
                      'font-mono text-[11px] tracking-tight shrink-0',
                      isActive ? 'text-forest-800 font-semibold' : 'text-charcoal-400'
                    )}
                  >
                    {item.num}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom About Section */}
        <div className="p-3 border-t border-ivory-200">
          <button
            type="button"
            onClick={() => handleNavClick('about')}
            className={cn(
              'w-full flex items-center gap-3 px-2.5 py-2.5 rounded-md transition-colors text-left select-none',
              currentTab === 'about'
                ? 'bg-sage-100 text-forest-800'
                : 'hover:bg-ivory-200/55 text-charcoal-800'
            )}
          >
            <div
              className={cn(
                'w-7 h-7 rounded-sm flex items-center justify-center shrink-0 border',
                currentTab === 'about'
                  ? 'bg-forest-800 text-ivory-50 border-forest-800'
                  : 'bg-[#FDFCF8] text-forest-800 border-ivory-200'
              )}
            >
              <Info className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[13px] font-medium text-charcoal-900 block truncate leading-tight">
                About
              </span>
              <span className="text-[11px] text-charcoal-500 block truncate mt-0.5 leading-tight">
                Platform &amp; methodology
              </span>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
};
