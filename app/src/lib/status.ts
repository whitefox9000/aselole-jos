import { AssetStatus } from './api-types';

type BadgeVariant =
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'info'
  | 'destructive'
  | 'outline';

export const ASSET_STATUS: Record<
  AssetStatus,
  { label: string; variant: BadgeVariant }
> = {
  available: { label: 'Available', variant: 'success' },
  in_use: { label: 'On Use', variant: 'primary' },
  maintenance: { label: 'Maintenance', variant: 'warning' },
  retired: { label: 'Retired', variant: 'secondary' },
};

export const ASSET_STATUS_ORDER: AssetStatus[] = [
  'available',
  'in_use',
  'maintenance',
  'retired',
];

/** "3d 4h" / "5h 20m" - used for age and solving time. */
export function formatDuration(hours?: number | null): string {
  if (hours === null || hours === undefined || Number.isNaN(hours)) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 24) {
    const whole = Math.floor(hours);
    const minutes = Math.round((hours - whole) * 60);
    return minutes ? `${whole}h ${minutes}m` : `${whole}h`;
  }
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours % 24);
  return rest ? `${days}d ${rest}h` : `${days}d`;
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Hours elapsed since a timestamp. */
export const hoursSince = (value: string) =>
  (Date.now() - new Date(value).getTime()) / 36e5;
