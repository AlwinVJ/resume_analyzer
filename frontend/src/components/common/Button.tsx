import React from 'react';
import { cn } from '../../utils/cn';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-sm transition-colors focus:outline-none focus:ring-2 focus:ring-forest-700/30 focus:ring-offset-1 focus:ring-offset-ivory-50 disabled:opacity-45 disabled:cursor-not-allowed select-none';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5',
    md: 'text-xs sm:text-[13px] px-4 py-2 gap-2',
    lg: 'text-sm px-5 py-2.5 gap-2.5 font-medium',
  };

  const variantStyles = {
    primary:
      'bg-forest-800 text-ivory-50 hover:bg-forest-700 border border-forest-800',
    secondary:
      'bg-charcoal-900 text-ivory-50 hover:bg-charcoal-800 border border-charcoal-900',
    outline:
      'bg-[#FDFCF8] text-charcoal-800 border border-ivory-200 hover:border-charcoal-400 hover:bg-ivory-100/60',
    ghost:
      'bg-transparent text-charcoal-700 hover:bg-ivory-200/60 hover:text-charcoal-900 border border-transparent',
    danger:
      'bg-rose-700 text-white hover:bg-rose-800 border border-rose-700',
  };

  return (
    <button
      className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-current shrink-0" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
};
