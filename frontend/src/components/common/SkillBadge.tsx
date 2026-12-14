import React from 'react';
import { cn } from '../../utils/cn';
import { Check, X, AlertTriangle } from 'lucide-react';

export interface SkillBadgeProps {
  name: string;
  type?: 'matched' | 'missing-required' | 'missing-preferred' | 'neutral';
  importance?: number;
  evidence?: string;
  className?: string;
}

export const SkillBadge: React.FC<SkillBadgeProps> = ({
  name,
  type = 'neutral',
  importance,
  evidence,
  className,
}) => {
  const styles = {
    matched: 'bg-sage-100/80 text-forest-800 border-sage-200 hover:bg-sage-100',
    'missing-required': 'bg-rose-50/80 text-rose-800 border-rose-200 hover:bg-rose-100/60',
    'missing-preferred': 'bg-terracotta-50 text-terracotta-700 border-terracotta-200 hover:bg-terracotta-100/60',
    neutral: 'bg-[#FDFCF8] text-charcoal-700 border-ivory-200 hover:bg-ivory-100/70',
  };

  const icons = {
    matched: <Check className="w-3 h-3 text-forest-700 shrink-0" />,
    'missing-required': <X className="w-3 h-3 text-rose-700 shrink-0" />,
    'missing-preferred': <AlertTriangle className="w-3 h-3 text-terracotta-600 shrink-0" />,
    neutral: null,
  };

  return (
    <span
      title={evidence || (importance ? `Weight: ${importance}` : undefined)}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-medium border transition-colors',
        styles[type],
        className
      )}
    >
      {icons[type]}
      <span className="capitalize">{name}</span>
      {type === 'missing-required' && (
        <span className="text-[9px] font-mono uppercase font-semibold text-rose-700 bg-rose-100 px-1 rounded-sm">
          Req
        </span>
      )}
    </span>
  );
};
