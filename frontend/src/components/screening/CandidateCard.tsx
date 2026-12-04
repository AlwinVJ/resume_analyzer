import React from 'react';
import { CandidateScreeningResult } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { CompatibilityBadge } from '../common/CompatibilityBadge';
import { Button } from '../common/Button';
import { formatDuration } from '../../utils/experience';
import { RELEVANCE_TOOLTIP } from './CandidateTable';
import {
  ChevronRight,
  Briefcase,
  GraduationCap,
  Sparkles,
  FileText,
  AlertCircle,
} from 'lucide-react';

export interface CandidateCardProps {
  candidate: CandidateScreeningResult;
  mode?: 'match' | 'relevance';
  onSelect: (candidate: CandidateScreeningResult) => void;
  isSelected?: boolean;
  onToggleSelect?: () => void;
  onRunFullAnalysis?: (candidate: CandidateScreeningResult) => void;
  isAnalyzing?: boolean;
  anyAnalyzing?: boolean;
  analysisError?: string;
}

export const CandidateCard: React.FC<CandidateCardProps> = ({
  candidate,
  mode = 'match',
  onSelect,
  isSelected,
  onToggleSelect,
  onRunFullAnalysis,
  isAnalyzing = false,
  anyAnalyzing = false,
  analysisError,
}) => {
  const isRelevance = mode === 'relevance' || candidate.score_type === 'relevance';
  const relevanceVal = candidate.relevance ?? candidate.score;
  const totalSkillsChecked = candidate.matched_skills.length + candidate.missing_skills.length;

  return (
    <div
      className={`bg-white rounded-xl border p-5 transition-all shadow-xs hover:shadow-card flex flex-col justify-between ${
        isSelected ? 'border-emerald-500 ring-2 ring-emerald-50' : 'border-slate-200'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-xs text-slate-700 shrink-0">
              {candidate.candidate_name.charAt(0)}
            </div>
            <div className="min-w-0">
              <h4
                onClick={() => onSelect(candidate)}
                className="font-semibold text-slate-900 text-sm leading-snug hover:text-emerald-600 cursor-pointer truncate"
              >
                {candidate.candidate_name}
              </h4>
              <p className="text-[11px] font-mono text-slate-400 truncate max-w-[160px]">
                {candidate.file_name}
              </p>
            </div>
          </div>

          {isRelevance ? (
            candidate.rank !== undefined && (
              <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                #{candidate.rank}
              </span>
            )
          ) : (
            candidate.verdict && <StatusBadge verdict={candidate.verdict} size="sm" />
          )}
        </div>

        {/* Score & Key Highlights */}
        <div
          className="my-4 flex items-center justify-between p-3 bg-slate-50/70 rounded-lg border border-slate-100"
          title={isRelevance ? RELEVANCE_TOOLTIP : undefined}
        >
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
              {isRelevance ? 'Relevance' : 'Match Rating'}
            </span>
            <span className="text-2xl font-bold font-mono text-slate-900">
              {isRelevance ? relevanceVal : `${candidate.score}%`}
            </span>
          </div>
          <div className="text-right text-xs">
            {isRelevance ? (
              <span className="text-slate-700 font-medium block">
                {candidate.matched_skills.length} of {totalSkillsChecked} skills
              </span>
            ) : (
              <>
                <span className="text-emerald-700 font-medium block">
                  {candidate.matched_skills.length} matched
                </span>
                <span className="text-slate-400 block text-[11px]">
                  {candidate.missing_skills.length} gaps
                </span>
              </>
            )}
          </div>
        </div>

        {isRelevance ? (
          <div className="space-y-2 text-xs text-slate-600 mb-4">
            {candidate.missing_required_skills && candidate.missing_required_skills.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {candidate.missing_required_skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border border-rose-300 text-rose-700 bg-white"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

            {candidate.evidence && candidate.evidence.length > 0 && (
              <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                {candidate.evidence[0].text}
              </p>
            )}

            {candidate.match_result && (
              <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-700">
                <span className="font-medium">Analysed: {candidate.match_result.final_score} ·</span>
                <StatusBadge verdict={candidate.match_result.verdict} size="sm" />
              </div>
            )}

            {analysisError && (
              <div className="p-2 rounded-lg bg-rose-50 border border-rose-200/70 text-[11px] text-rose-700 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{analysisError}</span>
              </div>
            )}
          </div>
        ) : (
          /* Details row (match mode) */
          <div className="space-y-1.5 text-xs text-slate-600 mb-4">
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-400 flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5" />
                Experience
              </span>
              <div className="text-right flex items-center gap-2">
                {typeof candidate.experience_years === 'number' && (
                  <span className="text-[11px] text-slate-500">
                    {formatDuration(Math.round(candidate.experience_years * 12))}
                  </span>
                )}
                <CompatibilityBadge
                  level={candidate.experience_compatibility}
                  plainTextIfNull
                  fallbackText="Not evaluated"
                  size="sm"
                />
              </div>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-400 flex items-center gap-1">
                <GraduationCap className="w-3.5 h-3.5" />
                Education
              </span>
              <div>
                <CompatibilityBadge
                  level={candidate.education_compatibility}
                  plainTextIfNull
                  fallbackText="Not evaluated"
                  size="sm"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
        {onToggleSelect && (
          <button
            type="button"
            onClick={onToggleSelect}
            className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition-colors ${
              isSelected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isSelected ? 'Selected' : 'Compare'}
          </button>
        )}

        {isRelevance ? (
          candidate.match_result ? (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 bg-white hover:bg-slate-50 text-slate-700"
              onClick={() => onSelect(candidate)}
              leftIcon={<FileText className="w-3.5 h-3.5 text-emerald-600" />}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            >
              View analysis
            </Button>
          ) : onRunFullAnalysis ? (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 bg-white hover:bg-slate-50 text-slate-700"
              isLoading={isAnalyzing}
              disabled={anyAnalyzing}
              onClick={() => onRunFullAnalysis(candidate)}
              leftIcon={!isAnalyzing ? <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> : undefined}
            >
              Run full analysis
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 bg-white hover:bg-slate-50 text-slate-700"
              onClick={() => onSelect(candidate)}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            >
              Details
            </Button>
          )
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="flex-1 bg-white hover:bg-slate-50 text-slate-700"
            onClick={() => onSelect(candidate)}
            rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
          >
            View Full Report
          </Button>
        )}
      </div>
    </div>
  );
};
