import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { analysisApi } from '../services/api/analysisApi';
import { CandidateScreeningResult, ApiError } from '../types';
import { Button } from '../components/common/Button';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { CandidateTable } from '../components/screening/CandidateTable';
import { CandidateCompareModal } from '../components/screening/CandidateCompareModal';
import {
  ArrowLeft,
  Calendar,
  Briefcase,
  FileText,
  Users,
  ArrowRight,
  Info,
  FileSearch,
  AlertTriangle,
} from 'lucide-react';

export const HistorySessionView: React.FC = () => {
  const {
    selectedHistorySession,
    setCurrentTab,
    navigateToCandidateDetail,
    openMatchResult,
    attachMatchResultToCandidate,
  } = useApp();

  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [candidatesToCompare, setCandidatesToCompare] = useState<CandidateScreeningResult[]>([]);
  const [analyzingResumeId, setAnalyzingResumeId] = useState<string | null>(null);
  const [analysisErrors, setAnalysisErrors] = useState<Record<string, string>>({});

  const isBulk = selectedHistorySession?.type === 'bulk';
  const isRelevanceSession = selectedHistorySession?.score_type === 'relevance';
  const hasCandidates = isBulk && Array.isArray(selectedHistorySession?.candidates);
  const candidateCount = hasCandidates ? selectedHistorySession!.candidates!.length : 0;

  const displayCandidates = useMemo(() => {
    if (!selectedHistorySession?.candidates) return [];
    const isV2 = (selectedHistorySession.schema_version ?? 1) >= 2;
    if (isV2) return selectedHistorySession.candidates;

    return selectedHistorySession.candidates.map((c) => ({
      ...c,
      experience_compatibility: null,
      education_compatibility: null,
    }));
  }, [selectedHistorySession]);

  if (!selectedHistorySession) {
    return (
      <EmptyState
        icon={<FileSearch className="w-5 h-5" />}
        title="No Analysis Session Selected"
        description="Select a record from your analysis history to inspect its detailed evaluation report."
        actionText="Back to History"
        onAction={() => setCurrentTab('history')}
      />
    );
  }

  const handleRunFullAnalysis = async (candidate: CandidateScreeningResult) => {
    if (analyzingResumeId) return;
    const targetSessionId = selectedHistorySession.id;
    const jd = selectedHistorySession.job_description;
    if (!jd?.trim()) return;

    setAnalyzingResumeId(candidate.resume_id);
    setAnalysisErrors((prev) => {
      const next = { ...prev };
      delete next[candidate.resume_id];
      return next;
    });

    try {
      const result = await analysisApi.analyze({
        resume_id: candidate.resume_id,
        job_description: jd,
      });
      attachMatchResultToCandidate(candidate.resume_id, result, false, {
        target: 'history',
        historyId: targetSessionId,
        jobDescription: jd,
      });
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setAnalysisErrors((prev) => ({
        ...prev,
        [candidate.resume_id]:
          apiErr.message || 'Full analysis could not be completed for this candidate.',
      }));
    } finally {
      setAnalyzingResumeId(null);
    }
  };

  const singleVerdict = selectedHistorySession.result?.verdict || selectedHistorySession.verdict;

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={() => setCurrentTab('history')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal-600 hover:text-forest-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Analysis History</span>
        </button>
      </div>

      {/* Editorial Session Header */}
      <div className="bg-[#FDFCF8] rounded-sm border border-ivory-200 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-ivory-100 text-charcoal-700 border border-ivory-200 uppercase tracking-[0.12em]">
                {isBulk ? 'Bulk Screening' : 'Single Analysis'}
              </span>
              {isRelevanceSession && selectedHistorySession.skill_source && (
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-sm border uppercase tracking-[0.08em] ${
                    selectedHistorySession.skill_source === 'ai'
                      ? 'bg-sage-100 text-forest-800 border-sage-200'
                      : 'bg-terracotta-50 text-terracotta-700 border-terracotta-200'
                  }`}
                >
                  {selectedHistorySession.skill_source === 'ai'
                    ? 'Skills: AI-extracted'
                    : 'Skills: keywords (AI unavailable)'}
                </span>
              )}
              <span className="flex items-center gap-1 font-mono text-[11px] text-charcoal-500">
                <Calendar className="w-3 h-3 text-charcoal-400" />
                {selectedHistorySession.date}
              </span>
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl font-normal text-charcoal-900 tracking-tight">
              {selectedHistorySession.job_title}
            </h1>

            <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal-600">
              <span className="flex items-center gap-1.5 font-medium text-charcoal-800">
                {isBulk ? (
                  <>
                    <Users className="w-3.5 h-3.5 text-forest-800" />
                    <span>
                      {isRelevanceSession && selectedHistorySession.total_candidates !== undefined
                        ? `Ranked ${selectedHistorySession.total_candidates} candidates · showing top ${
                            selectedHistorySession.returned ?? candidateCount
                          }`
                        : hasCandidates
                        ? `${candidateCount} ${candidateCount === 1 ? 'candidate' : 'candidates'} screened`
                        : selectedHistorySession.candidate_name}
                    </span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5 text-forest-800" />
                    <span>1 resume analyzed ({selectedHistorySession.candidate_name})</span>
                  </>
                )}
              </span>

              <span className="font-mono text-charcoal-500 bg-ivory-100 px-2 py-0.5 rounded-sm text-[11px] border border-ivory-200">
                {selectedHistorySession.file_name}
              </span>
            </div>
          </div>

          {/* Score & Verdict Summary Box */}
          <div className="flex items-center gap-4 bg-ivory-100/70 px-5 py-4 rounded-sm border border-ivory-200 shrink-0 self-start lg:self-center">
            {isRelevanceSession ? (
              <div className="flex flex-col items-end">
                <span className="font-serif text-2xl text-charcoal-900">
                  Top relevance {typeof selectedHistorySession.score === 'number' ? selectedHistorySession.score : '—'}
                </span>
                <span className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.12em] mt-0.5">
                  Candidate Pool Pre-Screen
                </span>
              </div>
            ) : (
              <>
                {selectedHistorySession.verdict && (
                  <StatusBadge verdict={selectedHistorySession.verdict} size="md" />
                )}
                <div className="flex flex-col items-end">
                  <span className="font-serif text-3xl text-charcoal-900">
                    {typeof selectedHistorySession.score === 'number' ? (
                      <>
                        {selectedHistorySession.score}
                        <span className="text-base font-sans text-charcoal-400">%</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </span>
                  <span className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.12em]">
                    {isBulk ? 'Average score' : 'Match score'}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {selectedHistorySession.jd_skills && selectedHistorySession.jd_skills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedHistorySession.jd_skills.map((skill, idx) => (
              <span
                key={idx}
                className="text-[11px] font-medium px-2 py-0.5 rounded-sm bg-ivory-100 text-charcoal-700 border border-ivory-200"
              >
                {skill}
              </span>
            ))}
          </div>
        )}

        {selectedHistorySession.warnings && selectedHistorySession.warnings.length > 0 && (
          <div className="p-3.5 rounded-sm border border-terracotta-200 bg-terracotta-50 text-xs text-terracotta-700 space-y-1">
            {selectedHistorySession.warnings.map((w, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {selectedHistorySession.job_description_snippet && (
          <div className="pt-4 border-t border-ivory-200">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.12em] mb-1.5">
              <Briefcase className="w-3.5 h-3.5 text-charcoal-400" />
              <span>Target Role Requirements</span>
            </div>
            <p className="text-xs sm:text-sm text-charcoal-600 leading-relaxed italic">
              &ldquo;{selectedHistorySession.job_description_snippet}&rdquo;
            </p>
          </div>
        )}
      </div>

      {/* Main Content */}
      {isBulk ? (
        hasCandidates ? (
          candidateCount > 0 ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-serif text-2xl font-normal text-charcoal-900">
                  Candidate ranking ({candidateCount})
                </h2>
                <p className="text-xs text-charcoal-500 mt-0.5">
                  {isRelevanceSession
                    ? 'Select any candidate to inspect pre-screen relevance signals or run a full analysis.'
                    : 'Select any candidate to view their full qualification breakdown and citations.'}
                </p>
              </div>

              <CandidateTable
                candidates={displayCandidates}
                mode={isRelevanceSession ? 'relevance' : 'match'}
                screeningKey={selectedHistorySession.id}
                onSelectCandidate={(c) =>
                  navigateToCandidateDetail(c, c.match_result, 'history-session', {
                    target: 'history',
                    historyId: selectedHistorySession.id,
                    jobDescription: selectedHistorySession.job_description,
                  })
                }
                onCompareCandidates={(candidates) => {
                  setCandidatesToCompare(candidates);
                  setCompareModalOpen(true);
                }}
                onRunFullAnalysis={
                  isRelevanceSession && selectedHistorySession.job_description
                    ? handleRunFullAnalysis
                    : undefined
                }
                analyzingResumeId={analyzingResumeId}
                analysisErrors={analysisErrors}
              />

              <CandidateCompareModal
                candidates={candidatesToCompare}
                mode={isRelevanceSession ? 'relevance' : 'match'}
                isOpen={compareModalOpen}
                onClose={() => setCompareModalOpen(false)}
                onSelectCandidate={(cand) => {
                  setCompareModalOpen(false);
                  navigateToCandidateDetail(cand, cand.match_result, 'history-session', {
                    target: 'history',
                    historyId: selectedHistorySession.id,
                    jobDescription: selectedHistorySession.job_description,
                  });
                }}
              />
            </div>
          ) : (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No Candidates Found"
              description="No candidates were returned for this screening session."
              actionText="Back to History"
              onAction={() => setCurrentTab('history')}
            />
          )
        ) : (
          <EmptyState
            icon={<Info className="w-5 h-5" />}
            title="Candidate Lists Unavailable"
            description="This session was saved before candidate lists were stored, so individual records are unavailable."
            actionText="Run New Screening"
            onAction={() => setCurrentTab('analyze')}
          />
        )
      ) : selectedHistorySession.result ? (
        <div className="bg-[#FDFCF8] border border-ivory-200 rounded-sm p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ivory-200">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-sm bg-sage-100 text-forest-800 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-medium text-charcoal-900">
                  {selectedHistorySession.candidate_name ||
                    selectedHistorySession.result.candidate_name}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal-500 mt-1">
                  <span className="font-mono bg-ivory-100 px-2 py-0.5 rounded-sm text-charcoal-700 border border-ivory-200">
                    {selectedHistorySession.file_name || selectedHistorySession.result.file_name}
                  </span>
                  {selectedHistorySession.result.experience_years !== null &&
                    selectedHistorySession.result.experience_years !== undefined && (
                      <span>{selectedHistorySession.result.experience_years} years experience</span>
                    )}
                  {selectedHistorySession.result.education_level && (
                    <span>{selectedHistorySession.result.education_level}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="font-serif text-3xl text-charcoal-900">
                  {selectedHistorySession.result.final_score ?? selectedHistorySession.score}%
                </div>
                <div className="text-[10px] font-mono text-charcoal-400 uppercase tracking-wider">
                  Match score
                </div>
              </div>
              {singleVerdict && <StatusBadge verdict={singleVerdict} size="md" />}
            </div>
          </div>

          {selectedHistorySession.result.summary && (
            <div>
              <h3 className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.12em] mb-1.5">
                Executive Summary
              </h3>
              <p className="text-sm text-charcoal-700 leading-relaxed">
                {selectedHistorySession.result.summary}
              </p>
            </div>
          )}

          <div className="pt-4 border-t border-ivory-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-charcoal-500">
              Full qualification breakdown, matched skills, and evidence citations available.
            </span>
            <Button
              variant="primary"
              onClick={() => openMatchResult(selectedHistorySession.result!, 'history-session')}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              View Full Analysis Report
            </Button>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={<FileSearch className="w-5 h-5" />}
          title="Analysis Result Unavailable"
          description="Detailed report data for this single analysis record could not be found."
          actionText="Back to History"
          onAction={() => setCurrentTab('history')}
        />
      )}
    </div>
  );
};
