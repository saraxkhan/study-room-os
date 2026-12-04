import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'panel flex flex-col items-center justify-center border-dashed p-8 text-center',
        className,
      )}
    >
      {icon && (
        <div className="border-border bg-surface-2 text-muted mb-3 flex size-10 items-center justify-center rounded-lg border">
          {icon}
        </div>
      )}
      <h3 className="text-fg text-base font-medium">{title}</h3>
      {description && <p className="text-muted mt-1 max-w-sm text-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
