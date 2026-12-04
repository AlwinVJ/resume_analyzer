import React, { useState } from 'react';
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
  FileText,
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

  const isRelevance = candidate.score_type === 'relevance';
  const relevanceVal = candidate.relevance ?? candidate.score;

  const experienceMonths =
    typeof candidate.experience_years === 'number'
      ? Math.round(candidate.experience_years * 12)
      : null;

  const handleRunFullAnalysis = async () => {
    if (!jobDescription?.trim()) {
      setAnalysisError('Target job description is required to run a full analysis.');
      return;
    }

    setAnalysisError(null);
    setIsAnalyzing(true);
    try {
      const result = await analysisApi.analyze({
        resume_id: candidate.resume_id,
        job_description: jobDescription,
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
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors shadow-2xs"
                title="Return to previous view"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {candidate.rank !== undefined && (
                  <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Rank #{candidate.rank}
                  </span>
                )}
                <FileText className="w-4 h-4 text-slate-600" />
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  {candidate.candidate_name}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                <span className="font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                  {candidate.file_name}
                </span>
                <span
                  className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200 cursor-help"
                  title={RELEVANCE_TOOLTIP}
                >
                  <span>Relevance {relevanceVal} / 100</span>
                  <Info className="w-3 h-3 text-slate-400" />
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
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

        {/* Error Alert */}
        {analysisError && (
          <ErrorAlert
            title="Full Analysis Could Not Be Completed"
            message={analysisError}
            onDismiss={() => setAnalysisError(null)}
            onRetry={handleRunFullAnalysis}
          />
        )}

        {/* Info Alert: Pre-screen note */}
        <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/60 text-xs text-blue-900 flex items-start gap-3">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-blue-950">Candidate Pool Pre-Screen</p>
            <p className="text-blue-800 mt-0.5 leading-relaxed">
              This is a pre-screen. Run a full analysis for the match score, experience and education.
            </p>
          </div>
        </div>

        {/* Relevance & Breakdown Card */}
        <Card
          title="Relevance Breakdown"
          subtitle="Pre-screen signals calculated against the target job description"
        >
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-100">
              <div className="space-y-1">
                <span
                  className="text-xs font-semibold text-slate-500 uppercase tracking-wider inline-flex items-center gap-1"
                  title={RELEVANCE_TOOLTIP}
                >
                  <span>Relevance</span>
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                </span>
                <div className="text-3xl font-bold font-mono text-slate-900">
                  {relevanceVal} <span className="text-base font-normal text-slate-400">/ 100</span>
                </div>
              </div>

              <div className="text-xs sm:text-sm font-medium text-slate-700 bg-white px-4 py-2.5 rounded-lg border border-slate-200/80">
                <span>Semantic similarity </span>
                <span className="font-mono font-bold text-slate-900">{semText}</span>
                <span className="mx-2 text-slate-300">·</span>
                <span>Skill coverage </span>
                <span className="font-mono font-bold text-slate-900">{covText}</span>
              </div>
            </div>

            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div
                className="h-full rounded-full bg-slate-600"
                style={{ width: `${Math.min(100, Math.max(0, relevanceVal))}%` }}
              />
            </div>
          </div>
        </Card>

        {/* Skills Coverage Breakdown */}
        <Card
          title={
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <span>Skills Comparison</span>
            </div>
          }
          subtitle={`${candidate.matched_skills.length} of ${
            candidate.matched_skills.length + candidate.missing_skills.length
          } target skills matched`}
        >
          <div className="space-y-4">
            <div>
              <h4 className="text-xs font-semibold text-emerald-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Matched Skills ({candidate.matched_skills.length})
              </h4>
              {candidate.matched_skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {candidate.matched_skills.map((skill, idx) => (
                    <SkillBadge key={idx} name={skill} type="matched" />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No matched skills recorded.</p>
              )}
            </div>

            {candidate.missing_skills.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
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

        {/* Evidence Snippets */}
        <Card
          title={
            <div className="flex items-center gap-2">
              <Quote className="w-4 h-4 text-slate-600" />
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
                  className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-600 uppercase text-[11px]">
                      {ev.section}
                    </span>
                    {ev.matched_terms && ev.matched_terms.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {ev.matched_terms.map((term, tIdx) => (
                          <span
                            key={tIdx}
                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-slate-700 leading-relaxed">{ev.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">No evidence snippets available.</p>
          )}
        </Card>
      </div>
    );
  }

  // Standard match-mode summary view
  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors shadow-2xs"
              title="Return to previous view"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" />
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                {candidate.candidate_name}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
              <span className="font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                {candidate.file_name}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {candidate.verdict && <StatusBadge verdict={candidate.verdict} size="md" />}
        </div>
      </div>

      {/* Info Alert: Screening Score Only */}
      <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/60 text-xs text-blue-900 flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="font-semibold text-blue-950">Screening Summary</p>
          <p className="text-blue-800 mt-0.5 leading-relaxed">
            Only the screening score is available for this candidate. Run <strong>Analyze Resume</strong> with this file for the full breakdown.
          </p>
        </div>
      </div>

      {/* Main Grid: Score + Qualifications Overview */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Score Radial Card (5 cols) */}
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

        {/* Experience & Education Overview (7 cols) */}
        <div className="md:col-span-7">
          <Card
            title="Qualification Overview"
            subtitle="Extracted candidate attributes from screening evaluation"
            className="h-full flex flex-col justify-between"
          >
            <div className="space-y-4">
              {/* Experience Row */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-lg border border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="w-4 h-4 text-blue-600" />
                  <div>
                    <span className="text-xs text-slate-500 block">Experience</span>
                    <span className="text-sm font-semibold text-slate-900">
                      {formatDuration(experienceMonths) || 'Not available'}
                    </span>
                  </div>
                </div>
                <div>
                  <CompatibilityBadge
                    level={candidate.experience_compatibility}
                    fallbackText="Not evaluated"
                    size="sm"
                  />
                </div>
              </div>

              {/* Education Row */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-lg border border-slate-100">
                <div className="flex items-center gap-2.5">
                  <GraduationCap className="w-4 h-4 text-purple-600" />
                  <div>
                    <span className="text-xs text-slate-500 block">Education Compatibility</span>
                    <span className="text-sm font-semibold text-slate-900">
                      {candidate.education_compatibility || 'Not evaluated'}
                    </span>
                  </div>
                </div>
                <div>
                  <CompatibilityBadge
                    level={candidate.education_compatibility}
                    fallbackText="Not evaluated"
                    size="sm"
                  />
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Skills Coverage Breakdown */}
      <Card
        title={
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-600" />
            <span>Extracted Skills</span>
          </div>
        }
        subtitle="Identified skills from candidate profile during screening"
      >
        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-semibold text-emerald-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Matched Skills ({candidate.matched_skills.length})
            </h4>
            {candidate.matched_skills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {candidate.matched_skills.map((skill, idx) => (
                  <SkillBadge key={idx} name={skill} type="matched" />
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No matched skills recorded.</p>
            )}
          </div>

          {candidate.missing_skills.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <h4 className="text-xs font-semibold text-amber-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Missing Requirement Gaps ({candidate.missing_skills.length})
              </h4>
              <div className="flex flex-wrap gap-2">
                {candidate.missing_skills.map((skill, idx) => (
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
