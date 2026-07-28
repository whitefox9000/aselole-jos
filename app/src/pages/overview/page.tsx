import { useQuery } from '@tanstack/react-query';
import { Boxes, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, unwrap } from '@/lib/api';
import { Asset, AssetStatus, AssetSummary } from '@/lib/api-types';
import { ASSET_STATUS, ASSET_STATUS_ORDER, formatDate } from '@/lib/status';
import { useBranches } from '@/hooks/use-lookups';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTable } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Container } from '@/components/common/container';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';

const RECENT_LIMIT = 8;

/** SUM() comes back as a string from mysql2, and as null on an empty table. */
const toCount = (value: number | string | null | undefined) =>
  Number(value ?? 0);

export function OverviewPage() {
  const { data: branches } = useBranches();

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['assets', 'summary'],
    queryFn: () =>
      api.get<{ data: AssetSummary }>('/assets/summary').then(unwrap),
  });

  const { data: assets, isLoading: assetsLoading } = useQuery({
    queryKey: ['assets', ''],
    queryFn: () => api.get<{ data: Asset[] }>('/assets').then(unwrap),
  });

  const recent = (assets ?? []).slice(0, RECENT_LIMIT);

  // The list is already ordered newest first, so counting per unit here saves
  // a second round trip.
  const perBranch = (branches ?? [])
    .map((branch) => ({
      id: branch.id,
      name: branch.name,
      count: (assets ?? []).filter((asset) => asset.branch_id === branch.id)
        .length,
    }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);

  return (
    <>
      <PageHeader
        title="Overview"
        description="Where every tracked device stands right now"
        actions={
          <Button asChild>
            <Link to="/assets">
              <Plus className="size-4" />
              Manage assets
            </Link>
          </Button>
        }
      />

      <Container>
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Total assets"
              value={summaryLoading ? null : toCount(summary?.total)}
              emphasis
            />
            {ASSET_STATUS_ORDER.map((status) => (
              <StatCard
                key={status}
                label={ASSET_STATUS[status].label}
                value={
                  summaryLoading
                    ? null
                    : toCount(summary?.[status as keyof AssetSummary])
                }
                status={status}
              />
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <h3 className="text-base font-medium text-mono">
                  Recently added
                </h3>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/assets">View all</Link>
                </Button>
              </div>
              {assetsLoading ? (
                <CardContent className="space-y-3 py-5">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-10 w-full" />
                  ))}
                </CardContent>
              ) : recent.length === 0 ? (
                <CardContent>
                  <EmptyState
                    icon={Boxes}
                    title="No assets yet"
                    description="Add your first device and it will show up here."
                    action={
                      <Button asChild size="sm">
                        <Link to="/assets">Add an asset</Link>
                      </Button>
                    }
                  />
                </CardContent>
              ) : (
                <CardTable>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-32">Tag</TableHead>
                        <TableHead>Asset</TableHead>
                        <TableHead className="w-36">Unit</TableHead>
                        <TableHead className="w-36">Status</TableHead>
                        <TableHead className="w-32">Added</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recent.map((asset) => (
                        <TableRow key={asset.id}>
                          <TableCell className="font-medium text-mono">
                            {asset.asset_tag}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-mono">
                                {asset.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {asset.category_name}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {asset.branch_name}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={ASSET_STATUS[asset.status].variant}
                              appearance="light"
                              size="sm"
                            >
                              {ASSET_STATUS[asset.status].label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {formatDate(asset.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardTable>
              )}
            </Card>

            <Card>
              <div className="border-b border-border px-5 py-4">
                <h3 className="text-base font-medium text-mono">
                  Assets by unit
                </h3>
              </div>
              <CardContent className="py-5">
                {perBranch.length === 0 ? (
                  <EmptyState
                    icon={Boxes}
                    title="Nothing to show"
                    description="Assets appear here once they are assigned to a unit."
                    compact
                  />
                ) : (
                  <div className="flex flex-col gap-4">
                    {perBranch.map((row) => (
                      <div key={row.id} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-mono">{row.name}</span>
                          <span className="font-medium text-mono">
                            {row.count}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted">
                          <div
                            className="h-1.5 rounded-full bg-primary"
                            style={{
                              width: `${Math.round((row.count / perBranch[0].count) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </Container>
    </>
  );
}

function StatCard({
  label,
  value,
  status,
  emphasis = false,
}: {
  label: string;
  value: number | null;
  status?: AssetStatus;
  emphasis?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 py-5">
        <div className="flex items-center gap-2">
          {status ? (
            <Badge
              variant={ASSET_STATUS[status].variant}
              appearance="light"
              size="sm"
            >
              {label}
            </Badge>
          ) : (
            <span className="text-sm font-medium text-muted-foreground">
              {label}
            </span>
          )}
        </div>
        {value === null ? (
          <Skeleton className="h-8 w-16" />
        ) : (
          <span
            className={
              emphasis
                ? 'text-3xl font-semibold text-mono'
                : 'text-2xl font-semibold text-mono'
            }
          >
            {value}
          </span>
        )}
      </CardContent>
    </Card>
  );
}
