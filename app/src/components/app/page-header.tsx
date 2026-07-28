import { ReactNode } from 'react';
import { Container } from '@/components/common/container';

/** Page title strip that sits above the page body. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Container>
      <div className="flex flex-wrap items-center justify-between gap-5 pb-7.5">
        <div className="flex flex-col justify-center gap-2">
          <h1 className="text-xl font-medium leading-none text-mono">{title}</h1>
          {description && (
            <div className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
              {description}
            </div>
          )}
        </div>
        {actions && <div className="flex items-center gap-2.5">{actions}</div>}
      </div>
    </Container>
  );
}
