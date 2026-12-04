import React from 'react';
import { useApp } from '../context/AppContext';
import { AnalysisResultView } from '../components/analysis/AnalysisResultView';
import { ScreeningSummaryView } from '../components/analysis/ScreeningSummaryView';
import { EmptyState } from '../components/common/EmptyState';
import { FileSearch } from 'lucide-react';

export const CandidateDetailView: React.FC = () => {
  const {
    selectedCandidate,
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
    return (
      <AnalysisResultView
        result={selectedMatchResult}
        onBack={handleBack}
      />
    );
  }

  if (selectedCandidate?.match_result) {
    return (
      <AnalysisResultView
        result={selectedCandidate.match_result}
        onBack={handleBack}
      />
    );
  }

  if (selectedCandidate) {
    const jobDescription =
      candidateDetailReturnTab === 'history-session'
        ? selectedHistorySession?.job_description
        : activeScreeningSession?.jobDescription;

    return (
      <ScreeningSummaryView
        candidate={selectedCandidate}
        jobDescription={jobDescription}
        onBack={handleBack}
        onAnalysisComplete={(result) =>
          attachMatchResultToCandidate(selectedCandidate.resume_id, result, true)
        }
      />
    );
  }

  return (
    <EmptyState
      icon={<FileSearch className="w-8 h-8 text-slate-400" />}
      title="No Candidate Selected"
      description="Select a candidate from the screening table or analysis history to view their evaluation details."
      actionText="Go to Bulk Screening"
      onAction={() => setCurrentTab('screening')}
    />
  );
};
