import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { analysisApi } from '../services/api/analysisApi';
import { historyApi } from '../services/api/historyApi';
import { CandidateScreeningResult, ApiError, AnalysisHistoryItem } from '../types';
import { CandidateTable, RELEVANCE_TOOLTIP } from '../components/screening/CandidateTable';
import { CandidateCard } from '../components/screening/CandidateCard';
import { CandidateCompareModal } from '../components/screening/CandidateCompareModal';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { ScoreGauge } from '../components/common/ScoreGauge';
import { StatusBadge } from '../components/common/StatusBadge';
import { STRONG_MATCH_MIN, MODERATE_MATCH_MIN, verdictForScore } from '../utils/verdict';
import { formatDuration } from '../utils/experience';
import {
  Users,
  ArrowRight,
  List,
  LayoutGrid,
  AlertTriangle,
  Plus,
} from 'lucide-react';

function formatRatioPct(val?: number | null): string {
  if (val === undefined || val === null) return 'Not available';
  const pct = val <= 1 ? Math.round(val * 100) : Math.round(val);
  return `${pct}%`;
}

export const BulkScreeningView: React.FC = () => {
  const {
    openAnalyzeWorkspace,
    navigateToCandidateDetail,
    activeScreeningSession,
    attachMatchResultToCandidate,
    openHistorySession,
  } = useApp();

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [candidatesToCompare, setCandidatesToCompare] = useState<CandidateScreeningResult[]>([]);
  const [analyzingResumeId, setAnalyzingResumeId] = useState<string | null>(null);
  const [analysisErrors, setAnalysisErrors] = useState<Record<string, string>>({});
  const [recentBulkHistory, setRecentBulkHistory] = useState<AnalysisHistoryItem[]>([]);

  useEffect(() => {
    if (!activeScreeningSession) {
      historyApi
        .getHistory()
        .then((items) => {
          setRecentBulkHistory((items || []).filter((i) => i.type === 'bulk').slice(0, 3));
        })
        .catch(() => {});
    }
  }, [activeScreeningSession]);

  const handleRunFullAnalysis = async (candidate: CandidateScreeningResult) => {
    if (analyzingResumeId || !activeScreeningSession) return;
    const targetHistoryId = activeScreeningSession.historyId;
    const targetJd = activeScreeningSession.jobDescription;
    if (!targetJd.trim()) return;

    setAnalyzingResumeId(candidate.resume_id);
    setAnalysisErrors((prev) => {
      const next = { ...prev };
      delete next[candidate.resume_id];
      return next;
    });

    try {
      const result = await analysisApi.analyze({
        resume_id: candidate.resume_id,
        job_description: targetJd,
      });
      attachMatchResultToCandidate(candidate.resume_id, result, false, {
        target: 'active',
        historyId: targetHistoryId,
        jobDescription: targetJd,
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

  if (!activeScreeningSession) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
              Bulk Results
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-2">
              Candidate screening results
            </h1>
            <p className="text-sm text-charcoal-600 mt-1.5">
              Start a bulk evaluation in Analyze Resume to rank candidates from the pool or an uploaded PDF batch.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => openAnalyzeWorkspace('bulk')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New bulk analysis
          </Button>
        </div>

        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No Active Bulk Screening Session"
          description="Screen the searchable candidate pool or upload multiple PDF resumes against a job description to inspect side-by-side rankings."
          actionText="Start Bulk Analysis"
          onAction={() => openAnalyzeWorkspace('bulk')}
        />

        {recentBulkHistory.length > 0 && (
          <div className="space-y-3">
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
              Previous Bulk Sessions
            </p>
            <div className="editorial-rule divide-y divide-ivory-200 border-b border-ivory-200">
              {recentBulkHistory.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openHistorySession(item)}
                  className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#FDFCF8] px-2 -mx-2 transition-colors group"
                >
                  <div>
                    <span className="text-sm font-medium text-charcoal-900 group-hover:text-forest-800 block">
                      {item.job_title}
                    </span>
                    <span className="text-xs text-charcoal-500 font-mono">
                      {item.file_name} · {item.date}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-charcoal-700 group-hover:text-forest-800 inline-flex items-center gap-1">
                    <span>Open session</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const candidates = activeScreeningSession.candidates;
  const meta = activeScreeningSession.screeningMeta;
  const failedList = activeScreeningSession.failedList || [];
  const resultsMode: 'match' | 'relevance' =
    activeScreeningSession.mode === 'pool' ? 'relevance' : 'match';
  const isRelevance = resultsMode === 'relevance';

  const roleTitle =
    meta?.job_title ||
    candidates[0]?.match_result?.job_title ||
    'Target Role';
  const totalProcessed = candidates.length + failedList.length;

  // Match mode metrics
  const avgMatchScore =
    candidates.length > 0
      ? Math.round(candidates.reduce((sum, c) => sum + c.score, 0) / candidates.length)
      : 0;
  const strongCount = candidates.filter((c) => c.score >= STRONG_MATCH_MIN).length;
  const moderateCount = candidates.filter(
    (c) => c.score >= MODERATE_MATCH_MIN && c.score < STRONG_MATCH_MIN
  ).length;

  // Relevance mode metrics
  const topRelevance = candidates.length > 0 ? (candidates[0].relevance ?? candidates[0].score) : 0;
  const analysedCount = candidates.filter((c) => Boolean(c.match_result)).length;
  const topThree = candidates.slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Editorial Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
            <span>Bulk Analysis</span>
            <span>·</span>
            <span>{isRelevance ? 'Candidate Pool Pre-Screen' : 'PDF Match Batch'}</span>
            {isRelevance && meta?.skill_source && (
              <>
                <span>·</span>
                <span
                  className={
                    meta.skill_source === 'ai' ? 'text-forest-800 font-medium' : 'text-terracotta-700 font-medium'
                  }
                >
                  {meta.skill_source === 'ai'
                    ? 'Skills: AI-extracted'
                    : 'Skills: keywords (AI unavailable)'}
                </span>
              </>
            )}
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-2">
            {totalProcessed} {totalProcessed === 1 ? 'candidate' : 'candidates'} for{' '}
            <span className="italic">{roleTitle}</span>
          </h1>

          <p className="text-sm text-charcoal-600 mt-1.5">
            {isRelevance && meta
              ? `Ranked ${meta.total_candidates} candidates · showing top ${meta.returned}. Pre-screen relevance carries no match verdict.`
              : `${candidates.length} completed · ${failedList.length} failed. Ranked by weighted match score.`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {candidates.length > 0 && (
            <div className="inline-flex border border-ivory-200 bg-[#FDFCF8] rounded-sm p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-sm transition-colors ${
                  viewMode === 'table'
                    ? 'bg-forest-800 text-ivory-50'
                    : 'text-charcoal-500 hover:text-charcoal-900'
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-sm transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-forest-800 text-ivory-50'
                    : 'text-charcoal-500 hover:text-charcoal-900'
                }`}
                title="Cards View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          )}

          <Button variant="outline" size="sm" onClick={() => openAnalyzeWorkspace('bulk')}>
            New bulk analysis
          </Button>
        </div>
      </div>

      {/* Extracted JD Skills & Warnings */}
      {isRelevance && meta && (meta.jd_skills.length > 0 || meta.warnings.length > 0) && (
        <div className="space-y-3">
          {meta.jd_skills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-500 mr-1">
                Target skills:
              </span>
              {meta.jd_skills.map((skill, idx) => (
                <span
                  key={idx}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-sm bg-[#FDFCF8] text-charcoal-800 border border-ivory-200"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          {meta.warnings.length > 0 && (
            <div className="p-3.5 rounded-sm border border-terracotta-200 bg-terracotta-50 text-xs text-terracotta-700 space-y-1">
              {meta.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section className="editorial-rule border-b border-ivory-200">
        {isRelevance ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-ivory-200">
            <div className="py-5 pr-4 lg:pr-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Pool Ranked
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {meta?.total_candidates ?? candidates.length}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                Readable indexed resumes
              </span>
            </div>

            <div className="py-5 px-4 lg:px-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Showing Top
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {meta?.returned ?? candidates.length}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">Returned by pre-screen</span>
            </div>

            <div className="py-5 pr-4 sm:px-4 lg:px-6" title={RELEVANCE_TOOLTIP}>
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Top Relevance
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {candidates.length > 0 ? topRelevance : '—'}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                0–100 pre-screen index
              </span>
            </div>

            <div className="py-5 pl-4 lg:pl-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Full Analyses
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {analysedCount}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                Run per row for full score
              </span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-ivory-200">
            <div className="py-5 pr-4 lg:pr-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Candidates Processed
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {totalProcessed}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                {candidates.length} completed · {failedList.length} failed
              </span>
            </div>

            <div className="py-5 px-4 lg:px-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Average Score
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {candidates.length > 0 ? avgMatchScore : '—'}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                {candidates.length > 0 ? verdictForScore(avgMatchScore) : 'No completed runs'}
              </span>
            </div>

            <div className="py-5 pr-4 sm:px-4 lg:px-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Strong Match
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {strongCount}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                Scoring {STRONG_MATCH_MIN} or above
              </span>
            </div>

            <div className="py-5 pl-4 lg:pl-6">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
                Moderate Match
              </span>
              <span className="font-serif text-3xl sm:text-4xl text-charcoal-900 block mt-2">
                {moderateCount}
              </span>
              <span className="text-xs text-charcoal-500 block mt-1">
                Scoring {MODERATE_MATCH_MIN}–{STRONG_MATCH_MIN - 1}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Top 3 Editorial Highlight Strip */}
      {topThree.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-normal text-charcoal-900">
            {isRelevance ? 'Highest ranked' : 'Most promising'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((cand, idx) => {
              const isFirst = idx === 0;
              const rankLabel = `RANK ${String(cand.rank ?? idx + 1).padStart(2, '0')}`;
              const displayScore = isRelevance ? (cand.relevance ?? cand.score) : cand.score;
              const totalSkills = (cand.matched_skills || []).length + (cand.missing_skills || []).length;

              return (
                <div
                  key={cand.resume_id}
                  onClick={() =>
                    navigateToCandidateDetail(cand, cand.match_result, 'screening', {
                      target: 'active',
                      historyId: activeScreeningSession.historyId,
                      jobDescription: activeScreeningSession.jobDescription,
                    })
                  }
                  className={`p-5 rounded-sm border cursor-pointer transition-colors flex flex-col justify-between gap-4 ${
                    isFirst
                      ? 'bg-forest-800 border-forest-800 text-ivory-50 hover:bg-forest-700'
                      : 'bg-[#FDFCF8] border-ivory-200 text-charcoal-900 hover:border-charcoal-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className={`text-[10px] font-mono uppercase tracking-[0.14em] block ${
                          isFirst ? 'text-sage-200' : 'text-charcoal-400'
                        }`}
                      >
                        {rankLabel}
                      </span>
                      <h3 className="font-serif text-xl font-normal mt-1 truncate">
                        {cand.candidate_name || cand.file_name}
                      </h3>
                      <p
                        className={`text-xs mt-1 ${
                          isFirst ? 'text-sage-200' : 'text-charcoal-500'
                        }`}
                      >
                        {isRelevance ? (
                          <>
                            Sem {formatRatioPct(cand.semantic_similarity)} · Skills{' '}
                            {(cand.matched_skills || []).length}/{totalSkills}
                          </>
                        ) : (
                          <>
                            {typeof cand.experience_years === 'number'
                              ? `${formatDuration(Math.round(cand.experience_years * 12))} · `
                              : ''}
                            {(cand.matched_skills || []).length}/{totalSkills} skills
                          </>
                        )}
                      </p>
                    </div>

                    {isFirst ? (
                      <span className="font-serif text-4xl leading-none shrink-0">
                        {displayScore}
                      </span>
                    ) : isRelevance ? (
                      <div className="w-12 h-12 rounded-full border border-dashed border-charcoal-300 flex flex-col items-center justify-center shrink-0">
                        <span className="font-serif text-lg leading-none text-charcoal-900">
                          {displayScore}
                        </span>
                        <span className="text-[8px] font-mono text-charcoal-400 uppercase">
                          rel
                        </span>
                      </div>
                    ) : (
                      <ScoreGauge score={displayScore} size="sm" label="" showVerdict={false} />
                    )}
                  </div>

                  <div className="space-y-3">
                    {cand.matched_skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cand.matched_skills.slice(0, 3).map((skill, sIdx) => (
                          <span
                            key={sIdx}
                            className={`text-[10px] px-2 py-0.5 rounded-sm font-medium ${
                              isFirst
                                ? 'bg-forest-700 text-ivory-50 border border-forest-600'
                                : 'bg-ivory-100 text-charcoal-700 border border-ivory-200'
                            }`}
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span
                        className={`text-xs font-medium inline-flex items-center gap-1 ${
                          isFirst ? 'text-ivory-50' : 'text-charcoal-800'
                        }`}
                      >
                        <span>{isRelevance ? 'Open candidate' : 'Open report'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                      {!isRelevance && cand.verdict && !isFirst && (
                        <StatusBadge verdict={cand.verdict} size="sm" showIcon={false} />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Candidate Ranking Table or Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-normal text-charcoal-900">
              Candidate ranking
            </h2>
            <p className="text-xs text-charcoal-500 mt-0.5">
              {isRelevance
                ? 'Sorted by backend relevance rank. Run a full analysis on any candidate for the match score, experience, and education breakdown.'
                : `Ranked by weighted match score (${STRONG_MATCH_MIN}+ Strong Match, ${MODERATE_MATCH_MIN}–${
                    STRONG_MATCH_MIN - 1
                  } Moderate Match).`}
            </p>
          </div>
        </div>

        {candidates.length > 0 ? (
          viewMode === 'table' ? (
            <CandidateTable
              candidates={candidates}
              mode={resultsMode}
              failedList={failedList}
              onSelectCandidate={(c) =>
                navigateToCandidateDetail(c, c.match_result, 'screening', {
                  target: 'active',
                  historyId: activeScreeningSession.historyId,
                  jobDescription: activeScreeningSession.jobDescription,
                })
              }
              onCompareCandidates={(selected) => {
                setCandidatesToCompare(selected);
                setCompareModalOpen(true);
              }}
              onRunFullAnalysis={isRelevance ? handleRunFullAnalysis : undefined}
              analyzingResumeId={analyzingResumeId}
              analysisErrors={analysisErrors}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {candidates.map((cand) => (
                <CandidateCard
                  key={cand.resume_id}
                  candidate={cand}
                  mode={resultsMode}
                  onSelect={(c) =>
                    navigateToCandidateDetail(c, c.match_result, 'screening', {
                      target: 'active',
                      historyId: activeScreeningSession.historyId,
                      jobDescription: activeScreeningSession.jobDescription,
                    })
                  }
                  onRunFullAnalysis={isRelevance ? handleRunFullAnalysis : undefined}
                  isAnalyzing={analyzingResumeId === cand.resume_id}
                  anyAnalyzing={analyzingResumeId !== null}
                  analysisError={analysisErrors[cand.resume_id]}
                />
              ))}
            </div>
          )
        ) : (
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title="No Candidates Returned"
            description={
              isRelevance
                ? 'Add readable PDFs to the candidate pool and run screening again.'
                : 'None of the uploaded PDFs could be analyzed cleanly.'
            }
            actionText="Return to Analyze Resume"
            onAction={() => openAnalyzeWorkspace('bulk')}
          />
        )}
      </section>

      <CandidateCompareModal
        candidates={candidatesToCompare}
        mode={resultsMode}
        isOpen={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        onSelectCandidate={(cand) => {
          setCompareModalOpen(false);
          navigateToCandidateDetail(cand, cand.match_result, 'screening', {
            target: 'active',
            historyId: activeScreeningSession.historyId,
            jobDescription: activeScreeningSession.jobDescription,
          });
        }}
      />
    </div>
  );
};
