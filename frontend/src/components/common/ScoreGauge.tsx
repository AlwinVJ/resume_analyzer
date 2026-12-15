import React from 'react';
import { cn } from '../../utils/cn';
import { STRONG_MATCH_MIN, MODERATE_MATCH_MIN } from '../../utils/verdict';

export interface ScoreGaugeProps {
  score: number; // 0 to 100
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  verdict?: string;
  subtext?: string;
  showVerdict?: boolean;
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  label = 'Match Score',
  size = 'md',
  verdict,
  subtext,
  showVerdict = true,
}) => {
  const numericScore = typeof score === 'number' && Number.isFinite(score) ? score : 0;
  const safeScore = Math.min(100, Math.max(0, Math.round(numericScore)));

  const config = {
    sm: { dimension: 84, stroke: 5, text: 'text-2xl', labelText: 'text-[9px]' },
    md: { dimension: 120, stroke: 7, text: 'text-3xl', labelText: 'text-[10px]' },
    lg: { dimension: 152, stroke: 9, text: 'text-4xl', labelText: 'text-[11px]' },
    xl: { dimension: 184, stroke: 10, text: 'text-5xl', labelText: 'text-xs' },
  }[size];

  const radius = (config.dimension - config.stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (safeScore / 100) * circumference;

  const getColor = () => {
    if (safeScore >= STRONG_MATCH_MIN) {
      return {
        stroke: '#0E2F1E',
        badge: 'bg-forest-800 text-ivory-50 border-forest-800',
        verdictDefault: 'Strong Match',
      };
    }
    if (safeScore >= MODERATE_MATCH_MIN) {
      return {
        stroke: '#316C4C',
        badge: 'bg-sage-100 text-forest-800 border-sage-200',
        verdictDefault: 'Moderate Match',
      };
    }
    return {
      stroke: '#C47934',
      badge: 'bg-terracotta-50 text-terracotta-700 border-terracotta-200',
      verdictDefault: 'Weak Match',
    };
  };

  const color = getColor();
  const displayVerdict = verdict || color.verdictDefault;

  return (
    <div className="flex flex-col items-center justify-center text-center">
      <div className="relative inline-flex items-center justify-center">
        <svg
          width={config.dimension}
          height={config.dimension}
          className="transform -rotate-90"
        >
          <circle
            cx={config.dimension / 2}
            cy={config.dimension / 2}
            r={radius}
            stroke="#E4E0D3"
            strokeWidth={config.stroke}
            fill="transparent"
          />
          <circle
            cx={config.dimension / 2}
            cy={config.dimension / 2}
            r={radius}
            stroke={color.stroke}
            strokeWidth={config.stroke}
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        </svg>

        <div className="absolute flex flex-col items-center justify-center text-center">
          <span className={cn('font-serif font-medium tracking-tight text-charcoal-900', config.text)}>
            {safeScore}
            <span className="text-sm font-sans text-charcoal-400 font-normal">%</span>
          </span>
          {label && (
            <span className={cn('text-charcoal-400 font-mono uppercase tracking-[0.1em]', config.labelText)}>
              {label}
            </span>
          )}
        </div>
      </div>

      {showVerdict && (
        <div className="mt-3">
          <span
            className={cn(
              'inline-flex items-center px-2.5 py-0.5 rounded-sm text-[10px] font-mono uppercase tracking-[0.08em] font-medium border',
              color.badge
            )}
          >
            {displayVerdict}
          </span>
        </div>
      )}

      {subtext && (
        <p className="mt-1.5 text-xs text-charcoal-500 max-w-[200px] leading-relaxed">
          {subtext}
        </p>
      )}
    </div>
  );
};
