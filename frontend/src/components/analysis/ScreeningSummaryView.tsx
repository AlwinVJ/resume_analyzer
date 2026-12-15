import React, { useEffect, useState } from 'react';
import { CandidateScreeningResult, MatchResult, ApiError } from '../../types';
import { analysisApi } from '../../services/api/analysisApi';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { ScoreGauge } from '../common/ScoreGauge';
import { StatusBadge } from '../common/StatusBadge';
import { CompatibilityBadge } from '../common/CompatibilityBadge';
import { SkillBadge } from '../common/SkillBadge';
import { ErrorAlert } from '../common/ErrorAlert';
import { RELEVANCE_TOOLTIP } from '../screening/CandidateTable';
import { formatDuration } from '../../utils/experience';
import {
  ArrowLeft,
  Info,
  Briefcase,
  GraduationCap,
  Layers,
  Sparkles,
  Quote,
} from 'lucide-react';

export interface ScreeningSummaryViewProps {
  candidate: CandidateScreeningResult;
  jobDescription?: string;
  onBack?: () => void;
  onAnalysisComplete?: (result: MatchResult) => void;
}

function formatRatioPercent(value?: number | null): string {
  if (value === undefined || value === null) return 'Not available';
  const pct = value <= 1 ? Math.round(value * 100) : Math.round(value);
  return `${pct}%`;
}

export const ScreeningSummaryView: React.FC<ScreeningSummaryViewProps> = ({
  candidate,
  jobDescription,
  onBack,
  onAnalysisComplete,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  useEffect(() => {
    setIsAnalyzing(false);
    setAnalysisError(null);
  }, [candidate.resume_id, jobDescription]);

  const isRelevance = candidate.score_type === 'relevance';
  const relevanceVal = candidate.relevance ?? candidate.score;

  const experienceMonths =
    typeof candidate.experience_years === 'number'
      ? Math.round(candidate.experience_years * 12)
      : null;

  const handleRunFullAnalysis = async () => {
    const submittedJd = jobDescription;
    if (!submittedJd?.trim()) {
      setAnalysisError('Target job description is required to run a full analysis.');
      return;
    }

    setAnalysisError(null);
    setIsAnalyzing(true);
    try {
      const result = await analysisApi.analyze({
        resume_id: candidate.resume_id,
        job_description: submittedJd,
      });
      onAnalysisComplete?.(result);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setAnalysisError(
        apiErr.message || 'Full analysis could not be completed. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (isRelevance) {
    const requiredSet = new Set(
      (candidate.missing_required_skills || []).map((s) => s.toLowerCase())
    );
    const evidenceList = candidate.evidence || [];
    const semText = formatRatioPercent(candidate.semantic_similarity);
    const covText = formatRatioPercent(candidate.skill_coverage);

    return (
      <div className="space-y-8">
        <div className="space-y-4">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal-600 hover:text-forest-800 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to results</span>
            </button>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-ivory-200">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
                <span>Candidate Pool Pre-Screen</span>
                {candidate.rank !== undefined && (
                  <>
                    <span>·</span>
                    <span>Rank #{candidate.rank}</span>
                  </>
                )}
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-1.5">
                {candidate.candidate_name}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal-600 mt-2">
                <span className="font-mono text-charcoal-600 bg-ivory-100 border border-ivory-200 px-2 py-0.5 rounded-sm text-[11px]">
                  {candidate.file_name}
                </span>
                <span
                  className="inline-flex items-center gap-1.5 font-mono font-medium text-charcoal-900 bg-ivory-100 px-2.5 py-0.5 rounded-sm border border-ivory-200 cursor-help"
                  title={RELEVANCE_TOOLTIP}
                >
                  <span>Relevance {relevanceVal} / 100</span>
                  <Info className="w-3 h-3 text-charcoal-400" />
                </span>
              </div>
            </div>

            <div className="shrink-0">
              <Button
                variant="primary"
                size="md"
                isLoading={isAnalyzing}
                disabled={isAnalyzing || !jobDescription?.trim()}
                onClick={handleRunFullAnalysis}
                leftIcon={!isAnalyzing ? <Sparkles className="w-4 h-4" /> : undefined}
              >
                Run full analysis
              </Button>
            </div>
          </div>
        </div>

        {analysisError && (
          <ErrorAlert
            title="Full Analysis Could Not Be Completed"
            message={analysisError}
            onDismiss={() => setAnalysisError(null)}
            onRetry={handleRunFullAnalysis}
          />
        )}

        <div className="p-4 rounded-sm border border-sage-200 bg-sage-50 text-xs text-charcoal-800 flex items-start gap-3">
          <Info className="w-4 h-4 text-forest-800 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-forest-900">Candidate Pool Pre-Screen</p>
            <p className="text-charcoal-600 mt-0.5 leading-relaxed">
              This is a pre-screen. Run a full analysis for the match score, experience and education.
            </p>
          </div>
        </div>

        <Card
          title="Relevance Breakdown"
          subtitle="Pre-screen signals calculated against the target job description"
        >
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-sm bg-ivory-50 border border-ivory-200">
              <div className="space-y-1">
                <span
                  className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.12em] inline-flex items-center gap-1"
                  title={RELEVANCE_TOOLTIP}
                >
                  <span>Relevance</span>
                  <Info className="w-3 h-3 text-charcoal-400" />
                </span>
                <div className="font-serif text-4xl text-charcoal-900">
                  {relevanceVal} <span className="text-base font-sans text-charcoal-400">/ 100</span>
                </div>
              </div>

              <div className="text-xs sm:text-sm text-charcoal-700 bg-[#FDFCF8] px-4 py-2.5 rounded-sm border border-ivory-200">
                <span>Semantic similarity </span>
                <span className="font-mono font-semibold text-charcoal-900">{semText}</span>
                <span className="mx-2 text-charcoal-300">·</span>
                <span>Skill coverage </span>
                <span className="font-mono font-semibold text-charcoal-900">{covText}</span>
              </div>
            </div>

            <div className="w-full bg-ivory-200 rounded-full h-2 overflow-hidden">
              <div
                className="h-full rounded-full bg-charcoal-700"
                style={{ width: `${Math.min(100, Math.max(0, relevanceVal))}%` }}
              />
            </div>
          </div>
        </Card>

        <Card
          title={
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-forest-800" />
              <span>Skills Comparison</span>
            </div>
          }
          subtitle={`${candidate.matched_skills.length} of ${
            candidate.matched_skills.length + candidate.missing_skills.length
          } target skills matched`}
        >
          <div className="space-y-4">
            <div>
              <h4 className="text-[10px] font-mono text-forest-800 uppercase tracking-[0.12em] mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                Matched Skills ({candidate.matched_skills.length})
              </h4>
              {candidate.matched_skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {candidate.matched_skills.map((skill, idx) => (
                    <SkillBadge key={idx} name={skill} type="matched" />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-charcoal-400 italic">No matched skills recorded.</p>
              )}
            </div>

            {candidate.missing_skills.length > 0 && (
              <div className="pt-3 border-t border-ivory-200">
                <h4 className="text-[10px] font-mono text-charcoal-700 uppercase tracking-[0.12em] mb-2 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-700" />
                  Missing Skills ({candidate.missing_skills.length})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {candidate.missing_skills.map((skill, idx) => {
                    const isReq = requiredSet.has(skill.toLowerCase());
                    return (
                      <SkillBadge
                        key={idx}
                        name={skill}
                        type={isReq ? 'missing-required' : 'missing-preferred'}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Card>

        <Card
          title={
            <div className="flex items-center gap-2">
              <Quote className="w-4 h-4 text-forest-800" />
              <span>Evidence Snippets ({evidenceList.length})</span>
            </div>
          }
          subtitle="Relevant excerpts matched during candidate pool pre-screening"
        >
          {evidenceList.length > 0 ? (
            <div className="space-y-3">
              {evidenceList.map((ev, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-sm bg-ivory-50 border border-ivory-200 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-charcoal-600 uppercase text-[10px] tracking-wider">
                      {ev.section}
                    </span>
                    {ev.matched_terms && ev.matched_terms.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {ev.matched_terms.map((term, tIdx) => (
                          <span
                            key={tIdx}
                            className="px-1.5 py-0.5 rounded-sm bg-[#FDFCF8] border border-ivory-200 text-charcoal-700 font-mono text-[10px]"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-charcoal-800 leading-relaxed">{ev.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-charcoal-400 italic">No evidence snippets available.</p>
          )}
        </Card>
      </div>
    );
  }

  // Standard match-mode summary view
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal-600 hover:text-forest-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-ivory-200">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
              Screening Summary
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-1.5">
              {candidate.candidate_name || candidate.file_name}
            </h1>
            <span className="font-mono text-charcoal-600 bg-ivory-100 border border-ivory-200 px-2 py-0.5 rounded-sm text-[11px] inline-block mt-2">
              {candidate.file_name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {candidate.verdict && <StatusBadge verdict={candidate.verdict} size="md" />}
          </div>
        </div>
      </div>

      <div className="p-4 rounded-sm border border-sage-200 bg-sage-50 text-xs text-charcoal-800 flex items-start gap-3">
        <Info className="w-4 h-4 text-forest-800 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-forest-900">Screening Summary</p>
          <p className="text-charcoal-600 mt-0.5 leading-relaxed">
            Only the screening score is available for this candidate. Run <strong>Analyze Resume</strong> with this file for the full breakdown.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-5">
          <Card className="p-6 flex flex-col items-center justify-center text-center h-full">
            <ScoreGauge
              score={candidate.score}
              label="Match Score"
              size="lg"
              verdict={candidate.verdict}
              showVerdict={!!candidate.verdict}
            />
          </Card>
        </div>

        <div className="md:col-span-7">
          <Card
            title="Qualification Overview"
            subtitle="Extracted candidate attributes from screening evaluation"
            className="h-full"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 bg-ivory-50 rounded-sm border border-ivory-200">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="w-4 h-4 text-forest-800" />
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-charcoal-500 block">
                      Experience
                    </span>
                    <span className="text-sm font-medium text-charcoal-900">
                      {formatDuration(experienceMonths) || 'Not available'}
                    </span>
                  </div>
                </div>
                <CompatibilityBadge
                  level={candidate.experience_compatibility}
                  fallbackText="Not evaluated"
                  size="sm"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 bg-ivory-50 rounded-sm border border-ivory-200">
                <div className="flex items-center gap-2.5">
                  <GraduationCap className="w-4 h-4 text-forest-800" />
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-charcoal-500 block">
                      Education Compatibility
                    </span>
                    <span className="text-sm font-medium text-charcoal-900">
                      {candidate.education_compatibility || 'Not evaluated'}
                    </span>
                  </div>
                </div>
                <CompatibilityBadge
                  level={candidate.education_compatibility}
                  fallbackText="Not evaluated"
                  size="sm"
                />
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card
        title={
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-forest-800" />
            <span>Extracted Skills</span>
          </div>
        }
        subtitle="Identified skills from candidate profile during screening"
      >
        <div className="space-y-4">
          <div>
            <h4 className="text-[10px] font-mono text-forest-800 uppercase tracking-[0.12em] mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
              Matched Skills ({(candidate.matched_skills || []).length})
            </h4>
            {(candidate.matched_skills || []).length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {(candidate.matched_skills || []).map((skill, idx) => (
                  <SkillBadge key={idx} name={skill} type="matched" />
                ))}
              </div>
            ) : (
              <p className="text-xs text-charcoal-400 italic">No matched skills recorded.</p>
            )}
          </div>

          {(candidate.missing_skills || []).length > 0 && (
            <div className="pt-3 border-t border-ivory-200">
              <h4 className="text-[10px] font-mono text-terracotta-700 uppercase tracking-[0.12em] mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-terracotta-500" />
                Missing Requirement Gaps ({(candidate.missing_skills || []).length})
              </h4>
              <div className="flex flex-wrap gap-2">
                {(candidate.missing_skills || []).map((skill, idx) => (
                  <SkillBadge key={idx} name={skill} type="missing-required" />
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};
