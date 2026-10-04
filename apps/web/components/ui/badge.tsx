import * as React from 'react';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'accent' | 'cyan' | 'success' | 'danger' | 'warn';

const tones: Record<Tone, string> = {
  neutral: 'border-border text-muted bg-surface-2',
  accent: 'border-accent/30 text-[#a5b4fc] bg-accent-soft',
  cyan: 'border-cyan/30 text-cyan bg-cyan-soft',
  success: 'border-break/30 text-break bg-break-soft',
  danger: 'border-danger/30 text-danger bg-danger-soft',
  warn: 'border-warn/30 text-warn bg-warn/10',
};

export function Badge({
  tone = 'neutral',
  dot,
  pulse,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone; dot?: boolean; pulse?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[10.5px] tracking-[0.1em] uppercase',
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span className="relative flex size-1.5">
          {pulse && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
          )}
          <span className="relative inline-flex size-1.5 rounded-full bg-current" />
        </span>
      )}
      {children}
    </span>
  );
}

export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-border-strong bg-surface-2 px-1 font-mono text-[10px] text-muted',
        className,
      )}
      {...props}
    />
  );
}
