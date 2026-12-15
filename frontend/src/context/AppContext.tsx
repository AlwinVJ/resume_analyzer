import React, { createContext, useContext, useState } from 'react';
import {
  MatchResult,
  CandidateScreeningResult,
  AnalysisHistoryItem,
  ScreeningResult,
} from '../types';
import { historyApi } from '../services/api/historyApi';
import {
  EvaluationSessionScope,
  doesSessionMatchScope,
  applyMatchResultToCandidates,
  applyScopedMatchResultToHistoryItems,
} from '../utils/evaluationScope';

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

export type { EvaluationSessionScope };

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
  selectedCandidateScope: EvaluationSessionScope | null;
  selectedHistorySession: AnalysisHistoryItem | null;
  setSelectedHistorySession: (session: AnalysisHistoryItem | null) => void;
  candidateDetailReturnTab: NavigationTab;
  setCandidateDetailReturnTab: (tab: NavigationTab) => void;
  activeScreeningSession: ActiveScreeningSession | null;
  setActiveScreeningSession: React.Dispatch<React.SetStateAction<ActiveScreeningSession | null>>;
  attachMatchResultToCandidate: (
    resumeId: string,
    matchResult: MatchResult,
    openReport?: boolean,
    scope?: EvaluationSessionScope
  ) => void;
  openHistorySession: (item: AnalysisHistoryItem) => void;
  openMatchResult: (result: MatchResult, returnTab?: NavigationTab) => void;
  navigateToCandidateDetail: (
    candidate: CandidateScreeningResult,
    result?: MatchResult,
    returnTab?: NavigationTab,
    scope?: EvaluationSessionScope
  ) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('dashboard');
  const [analyzeMode, setAnalyzeMode] = useState<AnalyzeWorkspaceMode>('individual');
  const [selectedMatchResult, setSelectedMatchResult] = useState<MatchResult | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateScreeningResult | null>(null);
  const [selectedCandidateScope, setSelectedCandidateScope] =
    useState<EvaluationSessionScope | null>(null);
  const [selectedHistorySession, setSelectedHistorySession] = useState<AnalysisHistoryItem | null>(null);
  const [candidateDetailReturnTab, setCandidateDetailReturnTab] = useState<NavigationTab>('screening');
  const [activeScreeningSession, setActiveScreeningSession] = useState<ActiveScreeningSession | null>(null);

  const openAnalyzeWorkspace = (mode: AnalyzeWorkspaceMode = 'individual') => {
    setAnalyzeMode(mode);
    setSelectedMatchResult(null);
    setSelectedCandidate(null);
    setSelectedCandidateScope(null);
    setCurrentTab('analyze');
  };

  const openHistorySession = (item: AnalysisHistoryItem) => {
    setSelectedHistorySession(item);
    setSelectedCandidate(null);
    setSelectedCandidateScope(null);
    setSelectedMatchResult(null);
    setCurrentTab('history-session');
  };

  const openMatchResult = (result: MatchResult, returnTab: NavigationTab = 'history-session') => {
    setSelectedCandidate(null);
    setSelectedCandidateScope(null);
    setSelectedMatchResult(result);
    setCandidateDetailReturnTab(returnTab);
    setCurrentTab('candidate-detail');
  };

  const navigateToCandidateDetail = (
    candidate: CandidateScreeningResult,
    result?: MatchResult,
    returnTab: NavigationTab = 'screening',
    scope?: EvaluationSessionScope
  ) => {
    const inferredScope: EvaluationSessionScope =
      scope ||
      (returnTab === 'history-session'
        ? {
            target: 'history',
            historyId: selectedHistorySession?.id ?? null,
            jobDescription: selectedHistorySession?.job_description,
          }
        : {
            target: 'active',
            historyId: activeScreeningSession?.historyId ?? null,
            jobDescription: activeScreeningSession?.jobDescription,
          });

    setSelectedCandidate(candidate);
    setSelectedCandidateScope(inferredScope);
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

  const persistScopedHistoryCandidateUpdate = async (
    resumeId: string,
    matchResult: MatchResult,
    scope: EvaluationSessionScope
  ) => {
    if (!scope.historyId) return;
    try {
      const localItems = historyApi.getLocalHistory();
      const { updatedItem } = applyScopedMatchResultToHistoryItems(
        localItems,
        resumeId,
        matchResult,
        scope
      );
      if (updatedItem) {
        await historyApi.saveHistoryItem(updatedItem);
      }
    } catch (err) {
      console.warn('Failed to update history session with candidate analysis:', err);
    }
  };

  const attachMatchResultToCandidate = (
    resumeId: string,
    matchResult: MatchResult,
    openReport: boolean = false,
    scope?: EvaluationSessionScope
  ) => {
    setSelectedCandidate((prev) => {
      if (!prev || prev.resume_id !== resumeId) return prev;
      if (
        scope &&
        selectedCandidateScope &&
        !doesSessionMatchScope(
          {
            id: selectedCandidateScope.historyId,
            jobDescription: selectedCandidateScope.jobDescription,
          },
          scope,
          selectedCandidateScope.target || 'active'
        )
      ) {
        return prev;
      }
      return { ...prev, match_result: matchResult };
    });

    if (openReport) {
      setSelectedMatchResult(matchResult);
    }

    setActiveScreeningSession((prev) => {
      if (
        !prev ||
        !doesSessionMatchScope(
          { id: prev.historyId, jobDescription: prev.jobDescription },
          scope,
          'active'
        )
      ) {
        return prev;
      }

      const { updated, candidates } = applyMatchResultToCandidates(
        prev.candidates,
        resumeId,
        matchResult
      );
      if (!updated) return prev;

      return {
        ...prev,
        candidates,
      };
    });

    setSelectedHistorySession((prev) => {
      if (
        !prev ||
        !prev.candidates ||
        !doesSessionMatchScope(
          { id: prev.id, jobDescription: prev.job_description },
          scope,
          'history'
        )
      ) {
        return prev;
      }

      const { updated, candidates } = applyMatchResultToCandidates(
        prev.candidates,
        resumeId,
        matchResult
      );
      if (!updated) return prev;

      return {
        ...prev,
        candidates,
      };
    });

    if (scope?.historyId) {
      void persistScopedHistoryCandidateUpdate(resumeId, matchResult, scope);
    }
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
        selectedCandidateScope,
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
