import React from 'react';
import { CandidateScreeningResult } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { CompatibilityBadge } from '../common/CompatibilityBadge';
import { Button } from '../common/Button';
import { formatDuration } from '../../utils/experience';
import { RELEVANCE_TOOLTIP } from './CandidateTable';
import {
  ArrowRight,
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
  const relevanceVal = candidate.relevance ?? candidate.score ?? 0;
  const matchedSkills = candidate.matched_skills || [];
  const missingSkills = candidate.missing_skills || [];
  const totalSkillsChecked = matchedSkills.length + missingSkills.length;

  return (
    <div
      className={`bg-[#FDFCF8] rounded-sm border p-5 transition-colors flex flex-col justify-between ${
        isSelected ? 'border-forest-800 ring-1 ring-forest-800/20' : 'border-ivory-200'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            {isRelevance && candidate.rank !== undefined && (
              <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-400 block mb-0.5">
                Rank {String(candidate.rank).padStart(2, '0')}
              </span>
            )}
            <button
              type="button"
              onClick={() => onSelect(candidate)}
              className="font-serif text-lg font-medium text-charcoal-900 hover:text-forest-800 text-left leading-snug truncate block max-w-full"
            >
              {candidate.candidate_name || candidate.file_name}
            </button>
            <p className="text-[11px] font-mono text-charcoal-400 truncate mt-0.5">
              {candidate.file_name}
            </p>
          </div>

          {!isRelevance && candidate.verdict && (
            <StatusBadge verdict={candidate.verdict} size="sm" />
          )}
        </div>

        <div
          className="my-4 flex items-center justify-between px-3.5 py-3 bg-ivory-50 rounded-sm border border-ivory-200"
          title={isRelevance ? RELEVANCE_TOOLTIP : undefined}
        >
          <div className="flex flex-col">
            <span className="text-[10px] font-mono uppercase text-charcoal-500 tracking-[0.12em]">
              {isRelevance ? 'Relevance' : 'Match Score'}
            </span>
            <span className="font-serif text-3xl text-charcoal-900 leading-none mt-1">
              {isRelevance ? relevanceVal : `${candidate.score ?? 0}%`}
            </span>
          </div>
          <div className="text-right text-xs">
            {isRelevance ? (
              <span className="font-mono text-charcoal-700 block">
                {matchedSkills.length}/{totalSkillsChecked} skills
              </span>
            ) : (
              <>
                <span className="text-forest-800 font-medium block">
                  {matchedSkills.length} matched
                </span>
                <span className="text-charcoal-500 block text-[11px]">
                  {missingSkills.length} gaps
                </span>
              </>
            )}
          </div>
        </div>

        {isRelevance ? (
          <div className="space-y-2 text-xs text-charcoal-600 mb-4">
            {candidate.missing_required_skills && candidate.missing_required_skills.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {candidate.missing_required_skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-sm border border-rose-300 text-rose-700 bg-rose-50/50"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

            {candidate.evidence && candidate.evidence.length > 0 && (
              <p className="text-[11px] text-charcoal-500 line-clamp-2 leading-relaxed">
                {candidate.evidence[0].text}
              </p>
            )}

            {candidate.match_result && (
              <div className="pt-2 border-t border-ivory-200 flex items-center gap-1.5 flex-wrap text-[11px] text-charcoal-700">
                <span className="font-mono">Analysed: {candidate.match_result.final_score} ·</span>
                <StatusBadge verdict={candidate.match_result.verdict} size="sm" />
              </div>
            )}

            {analysisError && (
              <div className="p-2 rounded-sm bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{analysisError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1.5 text-xs text-charcoal-600 mb-4">
            <div className="flex items-center justify-between py-1 border-b border-ivory-200">
              <span className="text-charcoal-500 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5" />
                Experience
              </span>
              <div className="text-right flex items-center gap-2">
                {typeof candidate.experience_years === 'number' && (
                  <span className="text-[11px] font-mono text-charcoal-500">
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
              <span className="text-charcoal-500 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5" />
                Education
              </span>
              <CompatibilityBadge
                level={candidate.education_compatibility}
                plainTextIfNull
                fallbackText="Not evaluated"
                size="sm"
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-3 border-t border-ivory-200">
        {onToggleSelect && (
          <button
            type="button"
            onClick={onToggleSelect}
            className={`text-xs px-2.5 py-1.5 rounded-sm border font-medium transition-colors ${
              isSelected
                ? 'bg-sage-100 text-forest-800 border-sage-300'
                : 'bg-[#FDFCF8] text-charcoal-700 border-ivory-200 hover:bg-ivory-100'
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
              className="flex-1"
              onClick={() => onSelect(candidate)}
              leftIcon={<FileText className="w-3.5 h-3.5 text-forest-800" />}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              View analysis
            </Button>
          ) : onRunFullAnalysis ? (
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              isLoading={isAnalyzing}
              disabled={anyAnalyzing}
              onClick={() => onRunFullAnalysis(candidate)}
              leftIcon={!isAnalyzing ? <Sparkles className="w-3.5 h-3.5 text-forest-800" /> : undefined}
            >
              Run full analysis
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => onSelect(candidate)}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              Details
            </Button>
          )
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => onSelect(candidate)}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Open report
          </Button>
        )}
      </div>
    </div>
  );
};
