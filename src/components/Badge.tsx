import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  className = ''
}) => {
  const getStyles = () => {
    switch (variant) {
      case 'primary':
        return 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/30';
      case 'success':
        return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30';
      case 'warning':
        return 'bg-amber-500/10 text-amber-400 border border-amber-500/30';
      case 'danger':
        return 'bg-rose-500/10 text-rose-400 border border-rose-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border border-slate-700';
    }
  };

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: '9999px',
        fontSize: '0.75rem',
        fontWeight: 600,
        lineHeight: 1.25
      }}
      className={`${getStyles()} ${className}`}
    >
      {children}
    </span>
  );
};
