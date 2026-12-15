import React from 'react';
import { cn } from '../../utils/cn';
import { MatchVerdict } from '../../types';

export interface StatusBadgeProps {
  verdict?: MatchVerdict | string | null;
  size?: 'sm' | 'md';
  showIcon?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  verdict,
  size = 'md',
  showIcon = true,
  className,
}) => {
  if (!verdict || typeof verdict !== 'string') {
    return null;
  }

  const normalized = verdict.toLowerCase();

  const isStrong =
    normalized.includes('strong') ||
    normalized.includes('high') ||
    normalized.includes('satisfied');
  const isModerate =
    normalized.includes('moderate') ||
    normalized.includes('medium') ||
    normalized.includes('partial');

  const getStyles = () => {
    if (isStrong) {
      return {
        badge: 'bg-forest-800 text-ivory-50 border-forest-800',
        dot: 'bg-emerald-300',
      };
    }
    if (isModerate) {
      return {
        badge: 'bg-sage-100 text-forest-800 border-sage-200',
        dot: 'bg-forest-600',
      };
    }
    return {
      badge: 'bg-ivory-100 text-charcoal-700 border-ivory-300',
      dot: 'bg-terracotta-600',
    };
  };

  const { badge, dot } = getStyles();

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.08em] font-medium border rounded-sm select-none whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[10px]',
        badge,
        className
      )}
    >
      {showIcon && <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dot)} />}
      <span>{verdict}</span>
    </span>
  );
};
