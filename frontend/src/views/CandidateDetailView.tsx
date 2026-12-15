import React from 'react';
import { useApp } from '../context/AppContext';
import { AnalysisResultView } from '../components/analysis/AnalysisResultView';
import { ScreeningSummaryView } from '../components/analysis/ScreeningSummaryView';
import { EmptyState } from '../components/common/EmptyState';
import { FileSearch } from 'lucide-react';

export const CandidateDetailView: React.FC = () => {
  const {
    selectedCandidate,
    selectedCandidateScope,
    selectedMatchResult,
    setCurrentTab,
    setSelectedMatchResult,
    setSelectedCandidate,
    candidateDetailReturnTab,
    activeScreeningSession,
    selectedHistorySession,
    attachMatchResultToCandidate,
  } = useApp();

  const handleBack = () => {
    if (candidateDetailReturnTab === 'screening') {
      setSelectedMatchResult(null);
      setSelectedCandidate(null);
    }
    setCurrentTab(candidateDetailReturnTab);
  };

  if (selectedMatchResult) {
    return <AnalysisResultView result={selectedMatchResult} onBack={handleBack} />;
  }

  if (selectedCandidate?.match_result) {
    return (
      <AnalysisResultView result={selectedCandidate.match_result} onBack={handleBack} />
    );
  }

  if (selectedCandidate) {
    const fallbackScope =
      candidateDetailReturnTab === 'history-session'
        ? {
            target: 'history' as const,
            historyId: selectedHistorySession?.id ?? null,
            jobDescription: selectedHistorySession?.job_description,
          }
        : {
            target: 'active' as const,
            historyId: activeScreeningSession?.historyId ?? null,
            jobDescription: activeScreeningSession?.jobDescription,
          };

    const targetScope = selectedCandidateScope ?? fallbackScope;
    const jobDescription = targetScope.jobDescription ?? fallbackScope.jobDescription;

    return (
      <ScreeningSummaryView
        candidate={selectedCandidate}
        jobDescription={jobDescription}
        onBack={handleBack}
        onAnalysisComplete={(result) =>
          attachMatchResultToCandidate(selectedCandidate.resume_id, result, true, targetScope)
        }
      />
    );
  }

  return (
    <EmptyState
      icon={<FileSearch className="w-5 h-5" />}
      title="No Candidate Selected"
      description="Select a candidate from Bulk Results or Analysis History to inspect their detailed evaluation."
      actionText="Go to Bulk Results"
      onAction={() => setCurrentTab('screening')}
    />
  );
};
