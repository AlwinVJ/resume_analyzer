import React from 'react';
import { cn } from '../../utils/cn';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className,
  title,
  subtitle,
  action,
  footer,
  noPadding = false,
  ...props
}) => {
  return (
    <div
      className={cn(
        'bg-[#FDFCF8] rounded-sm border border-ivory-200 shadow-card transition-colors',
        className
      )}
      {...props}
    >
      {(title || action || subtitle) && (
        <div className="flex items-start justify-between px-5 py-4 border-b border-ivory-200">
          <div className="min-w-0">
            {title && (
              <h3 className="font-serif text-lg font-medium text-charcoal-900 leading-snug">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-charcoal-500 mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {action && <div className="ml-4 shrink-0">{action}</div>}
        </div>
      )}

      <div className={cn(noPadding ? 'p-0' : 'p-5')}>{children}</div>

      {footer && (
        <div className="px-5 py-3 bg-ivory-100/60 border-t border-ivory-200 text-xs text-charcoal-600">
          {footer}
        </div>
      )}
    </div>
  );
};
