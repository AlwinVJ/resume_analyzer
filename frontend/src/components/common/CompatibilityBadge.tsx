import React from 'react';
import { cn } from '../../utils/cn';
import { CompatibilityLevel, EducationCompatibility } from '../../types';

export interface CompatibilityBadgeProps {
  level?: CompatibilityLevel | EducationCompatibility | string | null;
  size?: 'sm' | 'md';
  fallbackText?: string;
  plainTextIfNull?: boolean;
  className?: string;
}

export const CompatibilityBadge: React.FC<CompatibilityBadgeProps> = ({
  level,
  size = 'md',
  fallbackText = 'Not evaluated',
  plainTextIfNull = false,
  className,
}) => {
  if (!level || level === 'Not evaluated') {
    if (plainTextIfNull) {
      return (
        <span className={cn('text-charcoal-400 font-normal', size === 'sm' ? 'text-xs' : 'text-sm', className)}>
          {fallbackText}
        </span>
      );
    }
    return (
      <span
        className={cn(
          'inline-flex items-center font-mono uppercase tracking-[0.06em] font-medium border rounded-sm select-none bg-ivory-100 text-charcoal-500 border-ivory-200',
          size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]',
          className
        )}
      >
        <span>{fallbackText}</span>
      </span>
    );
  }

  const normalized = level.toLowerCase().trim();

  let styles = 'bg-ivory-100 text-charcoal-700 border-ivory-200';
  if (normalized === 'high' || normalized === 'exceeds' || normalized === 'meets') {
    styles = 'bg-sage-100 text-forest-800 border-sage-200';
  } else if (normalized === 'medium' || normalized === 'partially meets') {
    styles = 'bg-terracotta-50 text-terracotta-700 border-terracotta-200';
  } else if (normalized === 'low' || normalized === 'does not meet') {
    styles = 'bg-rose-50 text-rose-800 border-rose-200';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center font-mono uppercase tracking-[0.06em] font-medium border rounded-sm select-none',
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]',
        styles,
        className
      )}
    >
      <span>{level}</span>
    </span>
  );
};
