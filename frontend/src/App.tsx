import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { DashboardView } from './views/DashboardView';
import { AnalyzeView } from './views/AnalyzeView';
import { BulkScreeningView } from './views/BulkScreeningView';
import { HistoryView } from './views/HistoryView';
import { HistorySessionView } from './views/HistorySessionView';
import { CandidateDetailView } from './views/CandidateDetailView';
import { AboutView } from './views/AboutView';

const AppContent: React.FC = () => {
  const { currentTab } = useApp();

  return (
    <AppShell>
      {currentTab === 'dashboard' && <DashboardView />}
      {currentTab === 'analyze' && <AnalyzeView />}
      {currentTab === 'screening' && <BulkScreeningView />}
      {currentTab === 'history' && <HistoryView />}
      {currentTab === 'history-session' && <HistorySessionView />}
      {currentTab === 'candidate-detail' && <CandidateDetailView />}
      {currentTab === 'about' && <AboutView />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
