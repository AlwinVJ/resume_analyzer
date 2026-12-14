import React from 'react';
import { cn } from '../../utils/cn';
import { Button } from './Button';
import { FileText } from 'lucide-react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionText,
  onAction,
  className,
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center px-6 py-12 bg-[#FDFCF8] rounded-sm border border-dashed border-ivory-300',
        className
      )}
    >
      <div className="w-11 h-11 rounded-sm bg-ivory-100 border border-ivory-200 text-forest-800 flex items-center justify-center mb-4">
        {icon || <FileText className="w-5 h-5" />}
      </div>
      <h3 className="font-serif text-xl font-medium text-charcoal-900">{title}</h3>
      <p className="text-xs sm:text-sm text-charcoal-500 mt-1.5 max-w-md mb-6 leading-relaxed">
        {description}
      </p>
      {actionText && onAction && (
        <Button onClick={onAction} size="md" variant="primary">
          {actionText}
        </Button>
      )}
    </div>
  );
};
