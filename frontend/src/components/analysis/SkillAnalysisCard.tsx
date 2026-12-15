import React, { useState } from 'react';
import { Card } from '../common/Card';
import { SkillBadge } from '../common/SkillBadge';
import { SkillGapReport, MissingSkill } from '../../types';
import { Check, Copy, AlertTriangle, Layers } from 'lucide-react';

export interface SkillAnalysisCardProps {
  skillGap: SkillGapReport;
}

export const SkillAnalysisCard: React.FC<SkillAnalysisCardProps> = ({ skillGap }) => {
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<'all' | 'matched' | 'missing'>('all');

  const matchedSkills = skillGap?.matched_skills || [];
  const missingSkills = skillGap?.missing_skills || [];
  const jdSkills = skillGap?.jd_skills || [];
  const uncertainSkills = skillGap?.uncertain_skills || [];
  const matchPercentage = Math.round((skillGap?.overlap_ratio || 0) * 100);

  const handleCopyMissing = () => {
    const text = missingSkills.map((s) => s.skill).join(', ');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isRequired = (s: MissingSkill) => {
    if (s.type === 'required') return true;
    if (s.type === 'preferred') return false;
    return s.importance >= 0.8;
  };

  const requiredMissing = missingSkills.filter(isRequired);
  const preferredMissing = missingSkills.filter((s) => !isRequired(s));

  return (
    <Card
      title={
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-forest-800" />
          <span>Skill Coverage &amp; Gap Analysis</span>
        </div>
      }
      subtitle={`Matched ${matchedSkills.length} of ${jdSkills.length} target skills (${matchPercentage}%)`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-sm border border-ivory-200 p-0.5 bg-ivory-100/80 text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-sm transition-colors ${
                filter === 'all' ? 'bg-[#FDFCF8] font-medium text-charcoal-900' : 'text-charcoal-500'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('matched')}
              className={`px-2.5 py-1 rounded-sm transition-colors ${
                filter === 'matched' ? 'bg-[#FDFCF8] font-medium text-charcoal-900' : 'text-charcoal-500'
              }`}
            >
              Matched ({matchedSkills.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('missing')}
              className={`px-2.5 py-1 rounded-sm transition-colors ${
                filter === 'missing' ? 'bg-[#FDFCF8] font-medium text-charcoal-900' : 'text-charcoal-500'
              }`}
            >
              Gaps ({skillGap?.gap_count ?? missingSkills.length})
            </button>
          </div>

          {missingSkills.length > 0 && (
            <button
              type="button"
              onClick={handleCopyMissing}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-charcoal-700 hover:text-charcoal-900 bg-[#FDFCF8] border border-ivory-200 rounded-sm transition-colors"
              title="Copy missing skills list"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-forest-800" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Gaps'}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {(filter === 'all' || filter === 'matched') && (
          <div>
            <span className="text-[10px] font-mono text-forest-800 uppercase tracking-[0.12em] flex items-center gap-1.5 mb-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
              Verified Matched Skills ({matchedSkills.length})
            </span>
            {matchedSkills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {matchedSkills.map((skill, idx) => {
                  const ev = skillGap?.evidence_map?.[skill];
                  return (
                    <SkillBadge
                      key={idx}
                      name={skill}
                      type="matched"
                      evidence={ev?.quote ? `From ${ev.source_section}: "${ev.quote}"` : undefined}
                    />
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-charcoal-400 italic">No skills matched directly with requirements.</p>
            )}
          </div>
        )}

        {(filter === 'all' || filter === 'missing') && (
          <div className="space-y-4 pt-3 border-t border-ivory-200">
            {requiredMissing.length > 0 && (
              <div>
                <span className="text-[10px] font-mono text-rose-800 uppercase tracking-[0.12em] flex items-center gap-1.5 mb-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-700" />
                  Critical Missing Requirements ({requiredMissing.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {requiredMissing.map((s, idx) => (
                    <SkillBadge
                      key={idx}
                      name={s.skill}
                      type="missing-required"
                      importance={s.importance}
                    />
                  ))}
                </div>
              </div>
            )}

            {preferredMissing.length > 0 && (
              <div>
                <span className="text-[10px] font-mono text-terracotta-700 uppercase tracking-[0.12em] flex items-center gap-1.5 mb-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-terracotta-500" />
                  Secondary / Preferred Skill Gaps ({preferredMissing.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {preferredMissing.map((s, idx) => (
                    <SkillBadge
                      key={idx}
                      name={s.skill}
                      type="missing-preferred"
                      importance={s.importance}
                    />
                  ))}
                </div>
              </div>
            )}

            {missingSkills.length === 0 && (
              <p className="text-xs text-forest-800 font-medium">All target skills are matched.</p>
            )}
          </div>
        )}

        {uncertainSkills.length > 0 && (
          <div className="pt-3 border-t border-ivory-200">
            <span className="text-[10px] font-mono text-charcoal-500 uppercase tracking-[0.12em] flex items-center gap-1.5 mb-2">
              <AlertTriangle className="w-3.5 h-3.5 text-charcoal-400" />
              Contextually Uncertain Skills ({uncertainSkills.length})
            </span>
            <div className="flex flex-wrap gap-2">
              {uncertainSkills.map((skill, idx) => (
                <SkillBadge key={idx} name={skill} type="neutral" />
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
