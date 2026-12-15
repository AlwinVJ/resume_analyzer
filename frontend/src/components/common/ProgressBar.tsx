import React from 'react';
import { cn } from '../../utils/cn';

export interface ProgressBarProps {
  value: number; // 0 to 100
  label?: string;
  sublabel?: string;
  scoreDisplay?: string | number;
  color?: 'emerald' | 'blue' | 'indigo' | 'amber' | 'rose' | 'purple' | 'forest' | 'sage' | 'terracotta';
  size?: 'sm' | 'md' | 'lg';
  showPercentage?: boolean;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  label,
  sublabel,
  scoreDisplay,
  color = 'forest',
  size = 'md',
  showPercentage = true,
  className,
}) => {
  const safeValue = Math.min(100, Math.max(0, Math.round(value)));

  const sizeStyles = {
    sm: 'h-1.5',
    md: 'h-2',
    lg: 'h-2.5',
  };

  const colorStyles = {
    forest: 'bg-forest-800',
    emerald: 'bg-forest-700',
    sage: 'bg-forest-500',
    blue: 'bg-forest-600',
    indigo: 'bg-sage-600',
    amber: 'bg-terracotta-500',
    terracotta: 'bg-terracotta-500',
    rose: 'bg-rose-700',
    purple: 'bg-charcoal-700',
  };

  return (
    <div className={cn('w-full', className)}>
      {(label || showPercentage) && (
        <div className="flex items-center justify-between mb-1.5 text-xs gap-2">
          <div className="min-w-0">
            {label && <span className="font-medium text-charcoal-800">{label}</span>}
            {sublabel && <span className="text-charcoal-400 ml-1.5 font-mono text-[11px]">({sublabel})</span>}
          </div>
          <span className="font-semibold text-charcoal-800 font-mono shrink-0">
            {scoreDisplay !== undefined ? scoreDisplay : `${safeValue}%`}
          </span>
        </div>
      )}
      <div className={cn('w-full bg-ivory-200/80 rounded-full overflow-hidden', sizeStyles[size])}>
        <div
          className={cn('h-full rounded-full transition-all duration-500 ease-out', colorStyles[color])}
          style={{ width: `${safeValue}%` }}
        />
      </div>
    </div>
  );
};
