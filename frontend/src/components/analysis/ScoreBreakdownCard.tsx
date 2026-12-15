import React from 'react';
import { Card } from '../common/Card';
import { ScoreGauge } from '../common/ScoreGauge';
import { ProgressBar } from '../common/ProgressBar';
import { ScoreBreakdown } from '../../types';
import { CheckCircle2 } from 'lucide-react';

export interface ScoreBreakdownCardProps {
  finalScore: number;
  verdict: string;
  summary?: string;
  breakdown: ScoreBreakdown;
  breakdownMax?: ScoreBreakdown;
  insights: string[];
}

export const ScoreBreakdownCard: React.FC<ScoreBreakdownCardProps> = ({
  finalScore,
  verdict,
  summary,
  breakdown,
  breakdownMax,
  insights,
}) => {
  const maxWeights = breakdownMax || {
    skill_overlap: 35,
    semantic_similarity: 25,
    experience_match: 30,
    education_match: 10,
  };

  const maxSkill = maxWeights.skill_overlap || 35;
  const maxSemantic = maxWeights.semantic_similarity || 25;
  const maxExp = maxWeights.experience_match || 30;
  const maxEdu = maxWeights.education_match || 10;

  const skillVal = breakdown?.skill_overlap ?? 0;
  const semanticVal = breakdown?.semantic_similarity ?? 0;
  const expVal = breakdown?.experience_match ?? 0;
  const eduVal = breakdown?.education_match ?? 0;

  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-4 flex flex-col items-center justify-center p-4 lg:border-r lg:border-ivory-200">
          <ScoreGauge
            score={finalScore}
            label="Match Score"
            size="lg"
            verdict={verdict}
          />
        </div>

        <div className="lg:col-span-8 flex flex-col justify-between space-y-5">
          {summary && summary.trim().length > 0 && (
            <div className="p-4 bg-ivory-50 rounded-sm border border-ivory-200 text-xs sm:text-sm text-charcoal-800 leading-relaxed">
              <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-500 block mb-1">
                Executive Summary
              </span>
              {summary}
            </div>
          )}

          <div className="space-y-3">
            <h4 className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.14em]">
              Scoring Weight Breakdown
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ProgressBar
                label="Skill Overlap"
                sublabel={`Max ${maxSkill} pts`}
                value={Math.round((skillVal / maxSkill) * 100)}
                scoreDisplay={`${skillVal.toFixed(1)} / ${maxSkill}`}
                color="forest"
              />
              <ProgressBar
                label="Semantic Similarity"
                sublabel={`Max ${maxSemantic} pts`}
                value={Math.round((semanticVal / maxSemantic) * 100)}
                scoreDisplay={`${semanticVal.toFixed(1)} / ${maxSemantic}`}
                color="sage"
              />
              <ProgressBar
                label="Experience Alignment"
                sublabel={`Max ${maxExp} pts`}
                value={Math.round((expVal / maxExp) * 100)}
                scoreDisplay={`${expVal.toFixed(1)} / ${maxExp}`}
                color="forest"
              />
              <ProgressBar
                label="Education Match"
                sublabel={`Max ${maxEdu} pts`}
                value={Math.round((eduVal / maxEdu) * 100)}
                scoreDisplay={`${eduVal.toFixed(1)} / ${maxEdu}`}
                color="terracotta"
              />
            </div>
          </div>

          {insights && insights.length > 0 && (
            <div className="pt-3 border-t border-ivory-200">
              <h4 className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.14em] mb-2">
                Scoring Signals &amp; Verification
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {insights.map((insight, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-charcoal-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-forest-700 shrink-0 mt-0.5" />
                    <span>{insight}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
