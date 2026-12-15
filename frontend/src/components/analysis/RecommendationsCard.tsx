import React from 'react';
import { Card } from '../common/Card';
import { Lightbulb, ArrowRight } from 'lucide-react';

export interface RecommendationsCardProps {
  recommendations: string[];
}

export const RecommendationsCard: React.FC<RecommendationsCardProps> = ({
  recommendations,
}) => {
  return (
    <Card
      title={
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-forest-800" />
          <span>Actionable Recommendations</span>
        </div>
      }
      subtitle="Targeted suggestions grounded in detected skill and qualification gaps"
    >
      <div className="space-y-3">
        {recommendations && recommendations.length > 0 ? (
          recommendations.map((rec, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 p-3.5 rounded-sm bg-ivory-50 border border-ivory-200 text-xs text-charcoal-800 leading-relaxed"
            >
              <div className="w-5 h-5 rounded-sm bg-sage-100 text-forest-800 font-mono flex items-center justify-center shrink-0 font-semibold text-[11px] mt-0.5">
                {idx + 1}
              </div>
              <div className="flex-1">
                <p className="font-medium text-charcoal-900">{rec}</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-charcoal-400 shrink-0 mt-0.5" />
            </div>
          ))
        ) : (
          <div className="p-3 text-xs text-charcoal-500 italic">
            No recommendations were generated for this analysis.
          </div>
        )}
      </div>
    </Card>
  );
};
