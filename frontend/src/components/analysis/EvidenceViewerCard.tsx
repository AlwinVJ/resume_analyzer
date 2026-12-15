import React from 'react';
import { Card } from '../common/Card';
import { EvidenceItem } from '../../types';
import { Quote, CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface EvidenceViewerCardProps {
  evidence: EvidenceItem[];
}

export const EvidenceViewerCard: React.FC<EvidenceViewerCardProps> = ({ evidence }) => {
  return (
    <Card
      title={
        <div className="flex items-center gap-2">
          <Quote className="w-4 h-4 text-forest-800" />
          <span>Grounded Evidence &amp; Citations</span>
        </div>
      }
      subtitle="Excerpts retrieved directly from resume sections to substantiate scoring"
    >
      <div className="space-y-3">
        {evidence && evidence.length > 0 ? (
          evidence.map((item, idx) => {
            const isMatch = item.type === 'matched';
            return (
              <div
                key={idx}
                className={cn(
                  'p-3.5 rounded-sm border text-xs leading-relaxed',
                  isMatch
                    ? 'bg-sage-50 border-sage-200 text-charcoal-900'
                    : 'bg-terracotta-50 border-terracotta-200 text-charcoal-900'
                )}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5 font-medium">
                    {isMatch ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-terracotta-600 shrink-0" />
                    )}
                    <span className="capitalize">{item.section || 'Resume Text'}</span>
                  </div>
                  <span
                    className={cn(
                      'text-[10px] font-mono px-1.5 py-0.5 rounded-sm uppercase tracking-wider',
                      isMatch
                        ? 'bg-sage-100 text-forest-800'
                        : 'bg-terracotta-100 text-terracotta-700'
                    )}
                  >
                    {isMatch ? 'Matched Evidence' : 'Gap Note'}
                  </span>
                </div>
                <p className="italic font-serif text-sm text-charcoal-800">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>
            );
          })
        ) : (
          <p className="text-xs text-charcoal-400 italic">
            No specific text citations available for this run.
          </p>
        )}
      </div>
    </Card>
  );
};
