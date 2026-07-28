import { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Building2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { API_URL, apiAsset } from '@/lib/api';
import { PublicAsset } from '@/lib/api-types';
import { isLightColor, readableTextOn } from '@/lib/color';
import { ASSET_STATUS, formatDate, formatDateTime } from '@/lib/status';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { BrandBackground } from '@/components/common/brand-background';

/** Landing page for a scanned asset label. Deliberately public. */
export function AssetScanPage() {
  const { token } = useParams();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-asset', token],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/public/assets/${token}`);
      if (!response.ok) throw new Error('Asset not found');
      const payload = await response.json();
      return payload.data as PublicAsset;
    },
    retry: false,
  });

  if (isLoading) {
    return (
      <Shell>
        <Skeleton className="h-80 w-full rounded-xl" />
      </Shell>
    );
  }

  if (isError || !data) {
    return (
      <Shell>
        <Card className="border-border shadow-2xl">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" />
            </span>
            <h1 className="text-lg font-semibold text-mono">Unknown QR code</h1>
            <p className="text-sm text-muted-foreground">
              This label does not match any asset in the inventory.
            </p>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  const status = ASSET_STATUS[data.status];

  const details: Array<[string, string]> = [
    ['Category', data.category_name],
    ['Brand', data.brand || '—'],
    ['Model', data.model || '—'],
    ['Serial number', data.serial_number || '—'],
    ['Location', data.location || '—'],
    ['Purchased', formatDate(data.purchase_date)],
    ['Warranty until', formatDate(data.warranty_until)],
  ];

  // Branch colours are free-form and default to white, so the header foreground
  // has to be derived rather than assumed.
  const headerText = readableTextOn(data.primary_color, data.secondary_color);
  const headerIsPale =
    isLightColor(data.primary_color) && isLightColor(data.secondary_color);

  return (
    <Shell>
      <Card className="overflow-hidden border-border shadow-2xl">
        <div
          className="flex flex-col items-center gap-3 border-b border-border px-5 py-6"
          style={{
            background: `linear-gradient(135deg, ${data.primary_color}, ${data.secondary_color})`,
            color: headerText,
          }}
        >
          {data.branch_logo ? (
            <img
              src={apiAsset(data.branch_logo)}
              alt={data.branch_name}
              // A pale header needs no panel; a dark one does, because most
              // logos are dark artwork on transparency.
              className={
                headerIsPale
                  ? 'max-h-20 w-auto max-w-[240px] object-contain'
                  : 'max-h-20 w-auto max-w-[240px] rounded-xl bg-white p-2.5 object-contain'
              }
            />
          ) : (
            <Building2 className="size-9" />
          )}
          <div className="flex flex-col items-center text-center">
            <span className="text-base font-semibold">{data.branch_name}</span>
            <span className="text-xs opacity-80">
              {data.branch_code}
              {data.branch_phone ? ` · ${data.branch_phone}` : ''}
            </span>
          </div>
        </div>

        <CardContent className="flex flex-col gap-5 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-lg font-semibold text-mono">
                {data.name}
              </span>
              <span className="text-sm text-muted-foreground">
                {data.asset_tag}
              </span>
            </div>
            <Badge variant={status.variant} appearance="light">
              {status.label}
            </Badge>
          </div>

          {data.status === 'in_use' && data.holder_name && (
            <div className="rounded-lg bg-muted px-3 py-2.5 text-sm">
              <span className="text-muted-foreground">In use by </span>
              <span className="font-medium text-mono">{data.holder_name}</span>
              {data.holder_department_name && (
                <span className="text-muted-foreground">
                  {' '}
                  · {data.holder_department_name}
                </span>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Asset details
            </span>
            <div className="divide-y divide-border rounded-lg border border-border">
              {details.map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-start justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="shrink-0 text-muted-foreground">
                    {label}
                  </span>
                  <span className="min-w-0 break-words text-end text-mono">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {data.specs.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Hardware specification
              </span>
              <div className="divide-y divide-border rounded-lg border border-border">
                {data.specs.map((spec) => (
                  <div
                    key={spec.label}
                    className="flex items-start justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <span className="shrink-0 text-muted-foreground">
                      {spec.label}
                    </span>
                    <span className="min-w-0 break-words text-end text-mono">
                      {spec.value}
                      {spec.unit ? ` ${spec.unit}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.notes && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Notes
              </span>
              <p className="text-sm text-accent-foreground">{data.notes}</p>
            </div>
          )}

          <span className="text-center text-xs text-muted-foreground">
            Last updated {formatDateTime(data.updated_at)}
          </span>
        </CardContent>
      </Card>
    </Shell>
  );
}

/** Patterned backdrop with the card centred on top of it. */
function Shell({ children }: { children: ReactNode }) {
  return (
    // `grow` matters: the router mounts this straight into a flex row, so
    // without it the shell shrinks to the card and stops centring.
    // `self-start` stops the router's flex row from pinning this to the
    // viewport height, which would swallow the bottom padding on a long sheet.
    <div className="relative flex min-h-screen grow self-start justify-center p-3 sm:p-5">
      <BrandBackground />
      {/* `my-auto` rather than `items-center`: it centres the card when it fits
          and still scrolls to the very top when the spec sheet is taller than
          the screen, which align-items would clip. */}
      <div className="relative z-10 my-auto w-full max-w-lg">{children}</div>
    </div>
  );
}
