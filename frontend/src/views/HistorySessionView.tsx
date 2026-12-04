import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { analysisApi } from '../services/api/analysisApi';
import { CandidateScreeningResult, ApiError } from '../types';
import { Card } from '../components/common/Card';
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
  ChevronRight,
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

  // In records saved before schema_version 2, experience_compatibility and education_compatibility were fabricated.
  // Display them as null ("Not evaluated") at render time.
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
        icon={<FileSearch className="w-8 h-8 text-slate-400" />}
        title="No Analysis Session Selected"
        description="Select a record from your analysis history to view its detailed session report and candidates."
        actionText="Back to History"
        onAction={() => setCurrentTab('history')}
      />
    );
  }

  const handleRunFullAnalysis = async (candidate: CandidateScreeningResult) => {
    if (analyzingResumeId) return;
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
      attachMatchResultToCandidate(candidate.resume_id, result, false);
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
    <div className="space-y-6">
      {/* Top Back Navigation & Action Bar */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCurrentTab('history')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
          className="text-slate-600 hover:text-slate-900 -ml-2"
        >
          Back to History
        </Button>
      </div>

      {/* Session Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold uppercase tracking-wider">
                {isBulk ? 'Bulk Screening' : 'Single Analysis'}
              </span>
              {isRelevanceSession && selectedHistorySession.skill_source && (
                <span
                  className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                    selectedHistorySession.skill_source === 'ai'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {selectedHistorySession.skill_source === 'ai'
                    ? 'Skills: AI-extracted'
                    : 'Skills: keywords (AI unavailable)'}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {selectedHistorySession.date}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {selectedHistorySession.job_title}
            </h1>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                {isBulk ? (
                  <>
                    <Users className="w-4 h-4 text-purple-600" />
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
                    <FileText className="w-4 h-4 text-emerald-600" />
                    <span>1 resume analyzed ({selectedHistorySession.candidate_name})</span>
                  </>
                )}
              </span>

              <span className="font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded text-[11px] border border-slate-100">
                {selectedHistorySession.file_name}
              </span>
            </div>
          </div>

          {/* Score & Verdict Banner */}
          <div className="flex items-center gap-4 bg-slate-50/80 p-4 rounded-xl border border-slate-100 shrink-0 self-start lg:self-center">
            {isRelevanceSession ? (
              <div className="flex flex-col items-end">
                <span className="text-xl sm:text-2xl font-bold font-mono text-slate-900">
                  Top relevance {selectedHistorySession.score}
                </span>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                  Candidate Pool Pre-Screen
                </span>
              </div>
            ) : (
              <>
                {selectedHistorySession.verdict && (
                  <StatusBadge verdict={selectedHistorySession.verdict} size="md" />
                )}
                <div className="flex flex-col items-end">
                  <span className="text-2xl sm:text-3xl font-bold font-mono text-slate-900">
                    {selectedHistorySession.score}%
                  </span>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                    {isBulk ? 'Average score' : 'Match score'}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* JD Skills (if saved on pool session) */}
        {selectedHistorySession.jd_skills && selectedHistorySession.jd_skills.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {selectedHistorySession.jd_skills.map((skill, idx) => (
              <span
                key={idx}
                className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200"
              >
                {skill}
              </span>
            ))}
          </div>
        )}

        {/* Warnings (if saved on pool session) */}
        {selectedHistorySession.warnings && selectedHistorySession.warnings.length > 0 && (
          <div className="mt-4 p-3 rounded-lg border border-amber-200 bg-amber-50/70 text-xs text-amber-900 space-y-1">
            {selectedHistorySession.warnings.map((w, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Job Description Snippet (if available) */}
        {selectedHistorySession.job_description_snippet && (
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <Briefcase className="w-3.5 h-3.5 text-slate-400" />
              <span>Target Role Requirements</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed italic bg-slate-50/60 p-3 rounded-lg border border-slate-100">
              "{selectedHistorySession.job_description_snippet}"
            </p>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {isBulk ? (
        // Bulk Session View
        hasCandidates ? (
          candidateCount > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Ranked Candidates ({candidateCount})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isRelevanceSession
                      ? 'Select any candidate to view pre-screen signals or run a full analysis.'
                      : 'Select any candidate to view their complete match evaluation and qualification breakdown.'}
                  </p>
                </div>
              </div>

              <CandidateTable
                candidates={displayCandidates}
                mode={isRelevanceSession ? 'relevance' : 'match'}
                screeningKey={selectedHistorySession.id}
                onSelectCandidate={(c) =>
                  navigateToCandidateDetail(c, c.match_result, 'history-session')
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
                  navigateToCandidateDetail(cand, cand.match_result, 'history-session');
                }}
              />
            </div>
          ) : (
            <EmptyState
              icon={<Users className="w-8 h-8 text-slate-400" />}
              title="No Candidates Found"
              description="No candidates were returned for this screening session."
              actionText="Back to History"
              onAction={() => setCurrentTab('history')}
            />
          )
        ) : (
          <EmptyState
            icon={<Info className="w-8 h-8 text-amber-500" />}
            title="Candidate Lists Unavailable"
            description="This screening was saved before candidate lists were stored, so its individual results are unavailable. Run the screening again to see all candidates."
            actionText="Run New Screening"
            onAction={() => setCurrentTab('screening')}
          />
        )
      ) : (
        // Single Session View
        selectedHistorySession.result ? (
          <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {selectedHistorySession.candidate_name || selectedHistorySession.result.candidate_name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                    <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-600">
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
                  <div className="text-2xl font-bold font-mono text-slate-900">
                    {selectedHistorySession.result.final_score ?? selectedHistorySession.score}%
                  </div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Match score</div>
                </div>
                {singleVerdict && <StatusBadge verdict={singleVerdict} size="md" />}
              </div>
            </div>

            {selectedHistorySession.result.summary && (
              <div className="py-4">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Executive Summary
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {selectedHistorySession.result.summary}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                Full qualification breakdown, matched skills, and evidence citations available
              </span>
              <Button
                variant="primary"
                onClick={() => openMatchResult(selectedHistorySession.result!, 'history-session')}
                rightIcon={<ChevronRight className="w-4 h-4" />}
              >
                View Full Analysis Report
              </Button>
            </div>
          </Card>
        ) : (
          <EmptyState
            icon={<FileSearch className="w-8 h-8 text-slate-400" />}
            title="Analysis Result Unavailable"
            description="Detailed report data for this single analysis record could not be found."
            actionText="Back to History"
            onAction={() => setCurrentTab('history')}
          />
        )
      )}
    </div>
  );
};
