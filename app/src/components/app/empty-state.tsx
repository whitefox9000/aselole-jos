import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

/**
 * Shown wherever a list has no rows yet. The app ships with an empty
 * database on purpose, so these states double as onboarding hints.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 text-center ${
        compact ? 'py-8' : 'py-16'
      }`}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-mono">{title}</span>
        {description && (
          <span className="max-w-md text-sm text-muted-foreground">
            {description}
          </span>
        )}
      </div>
      {action}
    </div>
  );
}
