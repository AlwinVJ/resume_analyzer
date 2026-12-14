import React from 'react';
import { cn } from '../../utils/cn';

export interface CircularProgressProps {
  completed: number;
  total: number;
  failed?: number;
  size?: number;
  label?: string;
  className?: string;
}

export const CircularProgress: React.FC<CircularProgressProps> = ({
  completed,
  total,
  failed = 0,
  size = 120,
  label = 'resumes processed',
  className,
}) => {
  const stroke = 8;
  const dimension = size;
  const radius = (dimension - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const safeTotal = Math.max(1, total);
  const safeCompleted = Math.min(safeTotal, Math.max(0, completed));
  const safeFailed = Math.min(safeCompleted, Math.max(0, failed));
  const safeSuccessful = safeCompleted - safeFailed;

  const successfulRatio = safeSuccessful / safeTotal;
  const failedRatio = safeFailed / safeTotal;

  const successfulStrokeLength = successfulRatio * circumference;
  const failedStrokeLength = failedRatio * circumference;
  const failedOffset = -successfulStrokeLength;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={completed}
      aria-label={`Resumes processed: ${completed} of ${total}`}
      className={cn('inline-flex flex-col items-center justify-center text-center select-none', className)}
    >
      <div className="relative inline-flex items-center justify-center">
        <svg
          width={dimension}
          height={dimension}
          className="transform -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={dimension / 2}
            cy={dimension / 2}
            r={radius}
            stroke="#E4E0D3"
            strokeWidth={stroke}
            fill="transparent"
          />

          {safeSuccessful > 0 && (
            <circle
              cx={dimension / 2}
              cy={dimension / 2}
              r={radius}
              stroke="#0E2F1E"
              strokeWidth={stroke}
              fill="transparent"
              strokeDasharray={`${successfulStrokeLength} ${circumference}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              className="transition-all duration-300 ease-out"
            />
          )}

          {safeFailed > 0 && (
            <circle
              cx={dimension / 2}
              cy={dimension / 2}
              r={radius}
              stroke="#C47934"
              strokeWidth={stroke}
              fill="transparent"
              strokeDasharray={`${failedStrokeLength} ${circumference}`}
              strokeDashoffset={failedOffset}
              strokeLinecap="round"
              className="transition-all duration-300 ease-out"
            />
          )}
        </svg>

        <div className="absolute flex flex-col items-center justify-center text-center px-2">
          <span className="text-2xl font-serif font-medium tracking-tight text-charcoal-900">
            {completed} / {total}
          </span>
          <span className="text-[10px] text-charcoal-500 font-mono uppercase tracking-wider mt-0.5">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
};
