import React from 'react';
import { CandidateScreeningResult } from '../../types';
import { ScoreGauge } from '../common/ScoreGauge';
import { StatusBadge } from '../common/StatusBadge';
import { CompatibilityBadge } from '../common/CompatibilityBadge';
import { Button } from '../common/Button';
import { formatDuration } from '../../utils/experience';
import { X, Trophy, Check, AlertTriangle, Briefcase, GraduationCap, Layers, Sparkles } from 'lucide-react';

export interface CandidateCompareModalProps {
  candidates: CandidateScreeningResult[];
  mode?: 'match' | 'relevance';
  isOpen: boolean;
  onClose: () => void;
  onSelectCandidate: (candidate: CandidateScreeningResult) => void;
}

function formatPercentRatio(value: number | undefined | null): string {
  if (value === undefined || value === null) return 'Not available';
  const pct = value <= 1 ? Math.round(value * 100) : Math.round(value);
  return `${pct}%`;
}

export const CandidateCompareModal: React.FC<CandidateCompareModalProps> = ({
  candidates,
  mode,
  isOpen,
  onClose,
  onSelectCandidate,
}) => {
  if (!isOpen || candidates.length === 0) return null;

  const isRelevance =
    mode === 'relevance' ||
    (mode === undefined && candidates.every((c) => c.score_type === 'relevance'));

  const sorted = [...candidates].sort((a, b) => {
    const aScore = isRelevance ? (a.relevance ?? a.score) : a.score;
    const bScore = isRelevance ? (b.relevance ?? b.score) : b.score;
    return bScore - aScore;
  });
  const topPick = sorted[0];
  const topPickScore = isRelevance ? (topPick.relevance ?? topPick.score) : topPick.score;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-charcoal-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 sm:p-6">
      <div className="bg-[#FDFCF8] rounded-sm border border-ivory-200 shadow-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-editorial-in">
        {/* Header */}
        <div className="px-6 py-4 border-b border-ivory-200 flex items-center justify-between bg-ivory-50">
          <div>
            <h3 className="font-serif text-xl font-medium text-charcoal-900">
              Side-by-Side Comparison ({candidates.length})
            </h3>
            <p className="text-xs text-charcoal-500 mt-0.5">
              {isRelevance
                ? 'Pre-screen relevance, semantic similarity, and skill coverage side-by-side.'
                : 'Match score, skill coverage, experience, and education side-by-side.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-charcoal-400 hover:text-charcoal-800 hover:bg-ivory-200 transition-colors"
            aria-label="Close comparison"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Highlight Banner */}
        {candidates.length > 1 && topPick && (
          <div className="mx-6 mt-4 p-4 rounded-sm border border-forest-800/20 bg-sage-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-sm bg-forest-800 text-ivory-50 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-forest-800 block">
                  {isRelevance ? 'Highest Relevance' : 'Highest Match Score'}
                </span>
                <span className="text-sm font-medium text-charcoal-900">
                  {isRelevance
                    ? `${topPick.candidate_name} (Relevance ${topPickScore})`
                    : `${topPick.candidate_name} (${topPickScore}%)`}
                </span>
              </div>
            </div>
            <Button
              size="sm"
              variant={isRelevance ? 'outline' : 'primary'}
              onClick={() => onSelectCandidate(topPick)}
            >
              {isRelevance ? 'View Candidate' : 'Open Full Report'}
            </Button>
          </div>
        )}

        {/* Comparison Grid */}
        <div className="p-6 overflow-y-auto flex-1">
          <div
            className={`grid grid-cols-1 ${
              candidates.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
            } gap-5`}
          >
            {candidates.map((cand) => {
              const matchedSkills = cand.matched_skills || [];
              const missingSkills = cand.missing_skills || [];
              const candRelevance = cand.relevance ?? cand.score ?? 0;
              const isHighest =
                isRelevance && cand.resume_id === topPick.resume_id && candidates.length > 1;

              return (
                <div
                  key={cand.resume_id}
                  className={`bg-ivory-50/70 rounded-sm border p-5 flex flex-col justify-between space-y-4 ${
                    isHighest ? 'border-forest-800' : 'border-ivory-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      {!isRelevance && cand.verdict ? (
                        <StatusBadge verdict={cand.verdict} size="sm" />
                      ) : (
                        <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-charcoal-500">
                          Pre-screen
                        </span>
                      )}
                      <span className="text-xs font-mono text-charcoal-500">
                        Rank #{cand.rank ?? sorted.findIndex((x) => x.resume_id === cand.resume_id) + 1}
                      </span>
                    </div>
                    <h4 className="font-serif text-lg font-medium text-charcoal-900">
                      {cand.candidate_name || cand.file_name}
                    </h4>
                    <span className="text-[11px] text-charcoal-500 font-mono block truncate mt-0.5">
                      {cand.file_name}
                    </span>
                  </div>

                  {isRelevance ? (
                    <div className="py-3.5 px-4 bg-[#FDFCF8] rounded-sm border border-ivory-200 text-center space-y-2">
                      <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-400 block">
                        Relevance
                      </span>
                      <div className="font-serif text-3xl text-charcoal-900">{candRelevance}</div>
                      <div className="w-full bg-ivory-200 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-charcoal-700"
                          style={{ width: `${Math.min(100, Math.max(0, candRelevance))}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="py-2 flex justify-center">
                      <ScoreGauge score={cand.score ?? 0} size="sm" showVerdict={false} />
                    </div>
                  )}

                  {isRelevance ? (
                    <div className="space-y-2 text-xs border-t border-ivory-200 pt-3">
                      <div className="flex items-center justify-between py-1 border-b border-ivory-200">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-charcoal-400" />
                          Semantic Similarity
                        </span>
                        <span className="font-mono font-medium text-charcoal-900">
                          {formatPercentRatio(cand.semantic_similarity)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-ivory-200">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-charcoal-400" />
                          Skill Coverage
                        </span>
                        <span className="font-mono font-medium text-charcoal-900">
                          {formatPercentRatio(cand.skill_coverage)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-ivory-200">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-forest-800" />
                          Matched Skills
                        </span>
                        <span className="font-mono font-medium text-forest-800">
                          {matchedSkills.length}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-terracotta-600" />
                          Missing Skills
                        </span>
                        <span className="font-mono font-medium text-terracotta-700">
                          {missingSkills.length}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 text-xs border-t border-ivory-200 pt-3">
                      <div className="flex items-center justify-between py-1 border-b border-ivory-200">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-charcoal-400" />
                          Experience
                        </span>
                        <div className="text-right flex items-center gap-1.5">
                          {typeof cand.experience_years === 'number' && (
                            <span className="text-[11px] font-mono text-charcoal-500">
                              {formatDuration(Math.round(cand.experience_years * 12))}
                            </span>
                          )}
                          <CompatibilityBadge
                            level={cand.experience_compatibility}
                            plainTextIfNull
                            fallbackText="Not evaluated"
                            size="sm"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-ivory-200">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-forest-800" />
                          Matched Skills
                        </span>
                        <span className="font-mono font-medium text-forest-800">
                          {matchedSkills.length}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-ivory-200">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-terracotta-600" />
                          Skill Gaps
                        </span>
                        <span className="font-mono font-medium text-terracotta-700">
                          {missingSkills.length}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1">
                        <span className="text-charcoal-500 flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 text-charcoal-400" />
                          Education
                        </span>
                        <CompatibilityBadge
                          level={cand.education_compatibility}
                          plainTextIfNull
                          fallbackText="Not evaluated"
                          size="sm"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-ivory-200">
                    <span className="text-[10px] font-mono text-charcoal-400 uppercase tracking-[0.12em] block mb-1.5">
                      Matched Skills Preview
                    </span>
                    <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                      {matchedSkills.slice(0, 4).map((skill, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-sm bg-[#FDFCF8] text-charcoal-800 border border-ivory-200"
                        >
                          {skill}
                        </span>
                      ))}
                      {matchedSkills.length > 4 && (
                        <span className="text-[10px] font-mono text-charcoal-400 py-0.5">
                          +{matchedSkills.length - 4} more
                        </span>
                      )}
                      {matchedSkills.length === 0 && (
                        <span className="text-[10px] text-charcoal-400 italic">None listed</span>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onSelectCandidate(cand)}
                    className="w-full"
                  >
                    View Details
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-ivory-200 bg-ivory-50 flex items-center justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Comparison
          </Button>
        </div>
      </div>
    </div>
  );
};
