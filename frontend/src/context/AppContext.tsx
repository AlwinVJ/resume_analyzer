import React, { createContext, useContext, useState } from 'react';
import {
  MatchResult,
  CandidateScreeningResult,
  AnalysisHistoryItem,
  ScreeningResult,
} from '../types';
import { historyApi } from '../services/api/historyApi';

export type NavigationTab =
  | 'dashboard'
  | 'analyze'
  | 'screening'
  | 'history'
  | 'candidate-detail'
  | 'history-session'
  | 'about';

export type AnalyzeWorkspaceMode = 'individual' | 'bulk';

export interface ActiveScreeningSession {
  mode: 'pool' | 'upload';
  candidates: CandidateScreeningResult[];
  screeningMeta: Omit<ScreeningResult, 'candidates'> | null;
  failedList?: { fileName: string; reason: string }[];
  historyId: string | null;
  jobDescription: string;
  processedAt?: string;
}

interface AppContextType {
  currentTab: NavigationTab;
  setCurrentTab: (tab: NavigationTab) => void;
  analyzeMode: AnalyzeWorkspaceMode;
  setAnalyzeMode: (mode: AnalyzeWorkspaceMode) => void;
  openAnalyzeWorkspace: (mode?: AnalyzeWorkspaceMode) => void;
  selectedMatchResult: MatchResult | null;
  setSelectedMatchResult: (result: MatchResult | null) => void;
  selectedCandidate: CandidateScreeningResult | null;
  setSelectedCandidate: (candidate: CandidateScreeningResult | null) => void;
  selectedHistorySession: AnalysisHistoryItem | null;
  setSelectedHistorySession: (session: AnalysisHistoryItem | null) => void;
  candidateDetailReturnTab: NavigationTab;
  setCandidateDetailReturnTab: (tab: NavigationTab) => void;
  activeScreeningSession: ActiveScreeningSession | null;
  setActiveScreeningSession: React.Dispatch<React.SetStateAction<ActiveScreeningSession | null>>;
  attachMatchResultToCandidate: (resumeId: string, matchResult: MatchResult, openReport?: boolean) => void;
  openHistorySession: (item: AnalysisHistoryItem) => void;
  openMatchResult: (result: MatchResult, returnTab?: NavigationTab) => void;
  navigateToCandidateDetail: (
    candidate: CandidateScreeningResult,
    result?: MatchResult,
    returnTab?: NavigationTab
  ) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('dashboard');
  const [analyzeMode, setAnalyzeMode] = useState<AnalyzeWorkspaceMode>('individual');
  const [selectedMatchResult, setSelectedMatchResult] = useState<MatchResult | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateScreeningResult | null>(null);
  const [selectedHistorySession, setSelectedHistorySession] = useState<AnalysisHistoryItem | null>(null);
  const [candidateDetailReturnTab, setCandidateDetailReturnTab] = useState<NavigationTab>('screening');
  const [activeScreeningSession, setActiveScreeningSession] = useState<ActiveScreeningSession | null>(null);

  const openAnalyzeWorkspace = (mode: AnalyzeWorkspaceMode = 'individual') => {
    setAnalyzeMode(mode);
    if (mode === 'individual') {
      setSelectedMatchResult(null);
    }
    setCurrentTab('analyze');
  };

  const openHistorySession = (item: AnalysisHistoryItem) => {
    setSelectedHistorySession(item);
    setSelectedCandidate(null);
    setSelectedMatchResult(null);
    setCurrentTab('history-session');
  };

  const openMatchResult = (result: MatchResult, returnTab: NavigationTab = 'history-session') => {
    setSelectedCandidate(null);
    setSelectedMatchResult(result);
    setCandidateDetailReturnTab(returnTab);
    setCurrentTab('candidate-detail');
  };

  const navigateToCandidateDetail = (
    candidate: CandidateScreeningResult,
    result?: MatchResult,
    returnTab: NavigationTab = 'screening'
  ) => {
    setSelectedCandidate(candidate);
    if (result) {
      setSelectedMatchResult(result);
    } else if (candidate.match_result) {
      setSelectedMatchResult(candidate.match_result);
    } else {
      setSelectedMatchResult(null);
    }
    setCandidateDetailReturnTab(returnTab);
    setCurrentTab('candidate-detail');
  };

  const persistUpdatedHistoryCandidates = async (
    historyId: string,
    updatedCandidates: CandidateScreeningResult[]
  ) => {
    try {
      const localItems = historyApi.getLocalHistory();
      const target = localItems.find((item) => item.id === historyId);
      if (target) {
        await historyApi.saveHistoryItem({
          ...target,
          candidates: updatedCandidates,
        });
      }
    } catch (err) {
      console.warn('Failed to update history session with candidate analysis:', err);
    }
  };

  const attachMatchResultToCandidate = (
    resumeId: string,
    matchResult: MatchResult,
    openReport: boolean = false
  ) => {
    setSelectedCandidate((prev) =>
      prev && prev.resume_id === resumeId ? { ...prev, match_result: matchResult } : prev
    );
    if (openReport) {
      setSelectedMatchResult(matchResult);
    }

    setActiveScreeningSession((prev) => {
      if (!prev) return prev;
      const found = prev.candidates.some((c) => c.resume_id === resumeId);
      if (!found) return prev;

      const updatedCandidates = prev.candidates.map((c) =>
        c.resume_id === resumeId ? { ...c, match_result: matchResult } : c
      );

      if (prev.historyId) {
        void persistUpdatedHistoryCandidates(prev.historyId, updatedCandidates);
      }

      return {
        ...prev,
        candidates: updatedCandidates,
      };
    });

    setSelectedHistorySession((prev) => {
      if (!prev || !prev.candidates) return prev;
      const found = prev.candidates.some((c) => c.resume_id === resumeId);
      if (!found) return prev;

      const updatedCandidates = prev.candidates.map((c) =>
        c.resume_id === resumeId ? { ...c, match_result: matchResult } : c
      );

      const updatedSession: AnalysisHistoryItem = {
        ...prev,
        candidates: updatedCandidates,
      };
      void historyApi.saveHistoryItem(updatedSession).catch((err) => {
        console.warn('Failed to persist updated history session:', err);
      });

      return updatedSession;
    });
  };

  return (
    <AppContext.Provider
      value={{
        currentTab,
        setCurrentTab,
        analyzeMode,
        setAnalyzeMode,
        openAnalyzeWorkspace,
        selectedMatchResult,
        setSelectedMatchResult,
        selectedCandidate,
        setSelectedCandidate,
        selectedHistorySession,
        setSelectedHistorySession,
        candidateDetailReturnTab,
        setCandidateDetailReturnTab,
        activeScreeningSession,
        setActiveScreeningSession,
        attachMatchResultToCandidate,
        openHistorySession,
        openMatchResult,
        navigateToCandidateDetail,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
