import React, { useState } from 'react';
import { MatchResult } from '../../types';
import { ScoreBreakdownCard } from './ScoreBreakdownCard';
import { SkillAnalysisCard } from './SkillAnalysisCard';
import { ExperienceEducationCard } from './ExperienceEducationCard';
import { EvidenceViewerCard } from './EvidenceViewerCard';
import { RecommendationsCard } from './RecommendationsCard';
import { Button } from '../common/Button';
import {
  Download,
  RotateCcw,
  ArrowLeft,
  Briefcase,
  Calendar,
  AlertTriangle,
} from 'lucide-react';

export interface AnalysisResultViewProps {
  result: MatchResult;
  onBack?: () => void;
  onReAnalyze?: () => void;
}

export const AnalysisResultView: React.FC<AnalysisResultViewProps> = ({
  result,
  onBack,
  onReAnalyze,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'skills' | 'experience' | 'evidence'>('all');

  const handleExportJson = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(result, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `${(result.candidate_name || 'candidate').replace(/\s+/g, '_')}_analysis.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="space-y-8">
      {/* Top Bar */}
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
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
              Candidate Evaluation Report
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-1.5">
              {result.candidate_name || result.file_name || 'Candidate Analysis'}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal-600 mt-2">
              {typeof result.job_title === 'string' &&
                result.job_title &&
                !result.job_title.toLowerCase().startsWith('screening eval') && (
                <span className="flex items-center gap-1.5 font-medium text-charcoal-800">
                  <Briefcase className="w-3.5 h-3.5 text-forest-800" />
                  {result.job_title}
                </span>
              )}
              {result.created_at && (
                <span className="flex items-center gap-1 font-mono text-[11px] text-charcoal-500">
                  <Calendar className="w-3 h-3 text-charcoal-400" />
                  {new Date(result.created_at).toLocaleDateString()}
                </span>
              )}
              {result.file_name && (
                <span className="font-mono text-charcoal-600 bg-ivory-100 border border-ivory-200 px-2 py-0.5 rounded-sm text-[11px]">
                  {result.file_name}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {onReAnalyze && (
              <Button
                variant="outline"
                size="sm"
                onClick={onReAnalyze}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Re-analyze
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJson}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export JSON
            </Button>
          </div>
        </div>
      </div>

      {/* Backend Warnings if present */}
      {result.warnings && result.warnings.length > 0 && (
        <div className="p-3.5 rounded-sm border border-terracotta-200 bg-terracotta-50 text-xs text-terracotta-700 space-y-1">
          {result.warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-ivory-200 pb-2 text-xs">
        {[
          { id: 'all' as const, label: 'Comprehensive Overview' },
          { id: 'skills' as const, label: 'Skill Matrix' },
          { id: 'experience' as const, label: 'Experience & Education' },
          { id: 'evidence' as const, label: 'Evidence & Recommendations' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-sm transition-colors ${
              activeTab === tab.id
                ? 'bg-forest-800 text-ivory-50 font-medium'
                : 'text-charcoal-600 hover:bg-ivory-200/70 hover:text-charcoal-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {(activeTab === 'all' || activeTab === 'skills') && (
        <>
          <ScoreBreakdownCard
            finalScore={result.final_score}
            verdict={result.verdict}
            summary={result.summary}
            breakdown={result.breakdown}
            breakdownMax={result.breakdown_max}
            insights={result.insights || []}
          />
          {result.skill_gap && <SkillAnalysisCard skillGap={result.skill_gap} />}
        </>
      )}

      {(activeTab === 'all' || activeTab === 'experience') && (
        <ExperienceEducationCard
          experience={result.experience}
          education={result.education}
          experienceYears={result.experience_years}
          educationLevel={result.education_level}
        />
      )}

      {(activeTab === 'all' || activeTab === 'evidence') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <EvidenceViewerCard evidence={result.evidence || []} />
          <RecommendationsCard recommendations={result.recommendations || []} />
        </div>
      )}
    </div>
  );
};
