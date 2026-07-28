import { Fragment, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Boxes,
  ChevronsUpDown,
  MoreVertical,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, unwrap } from '@/lib/api';
import { Asset } from '@/lib/api-types';
import { notifyError } from '@/lib/notify';
import { ASSET_STATUS, ASSET_STATUS_ORDER, formatDate } from '@/lib/status';
import { useCrud } from '@/hooks/use-crud';
import { useAssetCategories, useBranches } from '@/hooks/use-lookups';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTable } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { ConfirmDelete } from '@/components/app/confirm-delete';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { AssetDialog, AssetFormValues } from './asset-dialog';
import { printLabelSheet } from './label-sheet';
import { QrDialog } from './qr-dialog';

const ALL = 'all';
const NONE = 'none';

type SortKey =
  | 'asset_tag'
  | 'name'
  | 'category_name'
  | 'branch_name'
  | 'department_name'
  | 'status'
  | 'warranty_until';

/** Locale-aware, so "Ā" and digits inside codes order the way people expect. */
const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const compareValues = (a: Asset, b: Asset, key: SortKey) => {
  if (key === 'warranty_until') {
    // Blank warranty dates sort last rather than jumping to the top.
    const left = a.warranty_until ?? '';
    const right = b.warranty_until ?? '';
    if (!left && !right) return 0;
    if (!left) return 1;
    if (!right) return -1;
    return left.localeCompare(right);
  }
  if (key === 'status') {
    return (
      ASSET_STATUS_ORDER.indexOf(a.status) - ASSET_STATUS_ORDER.indexOf(b.status)
    );
  }
  return collator.compare(String(a[key] ?? ''), String(b[key] ?? ''));
};

/** Column header that toggles asc -> desc -> back to the default grouping. */
function SortableHead({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; dir: 'asc' | 'desc' } | null;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort?.key === sortKey;
  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={
          active && sort.dir === 'desc'
            ? `Sorted by ${label}, descending — click to clear`
            : `Sort by ${label}`
        }
        className="flex items-center gap-1 hover:text-primary"
      >
        {label}
        {active ? (
          sort.dir === 'asc' ? (
            <ArrowUp className="size-3.5" />
          ) : (
            <ArrowDown className="size-3.5" />
          )
        ) : (
          <ChevronsUpDown className="size-3.5 opacity-40" />
        )}
      </button>
    </TableHead>
  );
}

export function AssetsPage() {
  const queryClient = useQueryClient();
  const { data: branches } = useBranches();
  const { data: categories } = useAssetCategories();

  const [branch, setBranch] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [search, setSearch] = useState('');

  const params = new URLSearchParams();
  if (branch !== ALL) params.set('branch_id', branch);
  if (category !== ALL) params.set('category_id', category);
  if (status !== ALL) params.set('status', status);
  if (search.trim()) params.set('q', search.trim());
  const queryString = params.toString();

  const { data: assets, isLoading } = useQuery({
    queryKey: ['assets', queryString],
    queryFn: () =>
      api
        .get<{ data: Asset[] }>(`/assets${queryString ? `?${queryString}` : ''}`)
        .then(unwrap),
  });

  const { create, update, remove } = useCrud('/assets', ['assets'], 'Asset');

  // Null means the default grouping: unit, then department, then category.
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(
    null,
  );

  const toggleSort = (key: SortKey) =>
    setSort((previous) => {
      if (previous?.key !== key) return { key, dir: 'asc' };
      // asc -> desc -> back to the default grouping
      return previous.dir === 'asc' ? { key, dir: 'desc' } : null;
    });

  const sorted = useMemo(() => {
    const rows = [...(assets ?? [])];
    if (!sort) {
      return rows.sort(
        (a, b) =>
          compareValues(a, b, 'branch_name') ||
          compareValues(a, b, 'department_name') ||
          compareValues(a, b, 'category_name') ||
          compareValues(a, b, 'asset_tag'),
      );
    }
    const direction = sort.dir === 'asc' ? 1 : -1;
    return rows.sort(
      (a, b) =>
        compareValues(a, b, sort.key) * direction ||
        compareValues(a, b, 'asset_tag'),
    );
  }, [assets, sort]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrAsset, setQrAsset] = useState<Asset | null>(null);

  // Selection for batch QR label printing.
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [printing, setPrinting] = useState(false);

  const visibleIds = useMemo(
    () => (assets ?? []).map((asset) => asset.id),
    [assets],
  );
  // A filter change can hide rows that are still selected.
  const selectedVisible = selectedIds.filter((id) => visibleIds.includes(id));
  const allSelected =
    visibleIds.length > 0 && selectedVisible.length === visibleIds.length;

  const toggleAll = () =>
    setSelectedIds(allSelected ? [] : [...new Set(visibleIds)]);

  const toggleOne = (id: number) =>
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );

  const handlePrintLabels = async () => {
    // Print in the order shown, so a sheet of labels matches the list on screen.
    const chosen = sorted.filter((asset) =>
      selectedVisible.includes(asset.id),
    );
    if (!chosen.length) return;
    try {
      setPrinting(true);
      await printLabelSheet(chosen);
    } catch (error) {
      notifyError(error, 'The labels could not be prepared');
    } finally {
      setPrinting(false);
    }
  };

  /** Editing needs the stored spec values, which the list does not carry. */
  const openEdit = async (asset: Asset) => {
    try {
      const detail = await api
        .get<{ data: Asset }>(`/assets/${asset.id}`)
        .then(unwrap);
      setEditing(detail);
      setDialogOpen(true);
    } catch (error) {
      notifyError(error, 'Could not load this asset');
    }
  };

  const handleSubmit = (values: AssetFormValues) => {
    const body = {
      name: values.name.trim(),
      branch_id: values.branch_id,
      category_id: values.category_id,
      department_id: values.department_id,
      status: values.status,
      holder_name: values.holder_name,
      holder_department_id:
        values.holder_department_id === NONE
          ? null
          : values.holder_department_id,
      brand: values.brand,
      model: values.model,
      serial_number: values.serial_number,
      location: values.location,
      purchase_date: values.purchase_date,
      purchase_cost: values.purchase_cost,
      warranty_until: values.warranty_until,
      notes: values.notes,
      specs: values.specs,
    };
    const done = {
      onSuccess: () => {
        setDialogOpen(false);
        queryClient.invalidateQueries({ queryKey: ['assets'] });
      },
    };
    if (editing) {
      update.mutate({ id: editing.id, body }, done);
    } else {
      create.mutate(body, done);
    }
  };

  return (
    <Fragment>
      <PageHeader
        title="Asset Inventory"
        description="Every device, its specs, and who is using it."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" />
            Add asset
          </Button>
        }
      />

      <Container>
        <Card>
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border px-5 py-4">
            <div className="relative w-full sm:w-64">
              <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="ps-9"
                placeholder="Search tag, name, serial, holder…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <Select value={branch} onValueChange={setBranch}>
              <SelectTrigger className="w-auto min-w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All units</SelectItem>
                {branches?.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-auto min-w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All categories</SelectItem>
                {categories?.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-auto min-w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any state</SelectItem>
                {ASSET_STATUS_ORDER.map((item) => (
                  <SelectItem key={item} value={item}>
                    {ASSET_STATUS[item].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedVisible.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 border-b border-border bg-primary/5 px-5 py-3">
              <span className="text-sm font-medium text-mono">
                {selectedVisible.length} asset
                {selectedVisible.length === 1 ? '' : 's'} selected
              </span>
              <Button size="sm" onClick={handlePrintLabels} disabled={printing}>
                <Printer className="size-4" />
                {printing ? 'Preparing…' : 'Print QR labels'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds([])}
              >
                <X className="size-4" />
                Clear
              </Button>
            </div>
          )}

          {isLoading ? (
            <CardContent className="space-y-3 p-5">
              {[0, 1, 2, 3].map((key) => (
                <Skeleton key={key} className="h-12 w-full" />
              ))}
            </CardContent>
          ) : !assets?.length ? (
            <CardContent>
              <EmptyState
                icon={Boxes}
                title="No assets found"
                description="Add your first device. Categories and their spec fields are configured in Settings."
                action={
                  <Button
                    onClick={() => {
                      setEditing(null);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="size-4" />
                    Add asset
                  </Button>
                }
              />
            </CardContent>
          ) : (
            <CardTable>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={
                          allSelected
                            ? true
                            : selectedVisible.length
                              ? 'indeterminate'
                              : false
                        }
                        onCheckedChange={toggleAll}
                        aria-label="Select all assets"
                      />
                    </TableHead>
                    <SortableHead
                      className="w-32"
                      label="Tag"
                      sortKey="asset_tag"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <SortableHead
                      label="Asset"
                      sortKey="name"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <SortableHead
                      className="w-36"
                      label="Category"
                      sortKey="category_name"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <SortableHead
                      className="w-36"
                      label="Unit"
                      sortKey="branch_name"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <SortableHead
                      className="w-36"
                      label="Department"
                      sortKey="department_name"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <SortableHead
                      className="w-44"
                      label="Operational use"
                      sortKey="status"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <SortableHead
                      className="w-32"
                      label="Warranty"
                      sortKey="warranty_until"
                      sort={sort}
                      onSort={toggleSort}
                    />
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map((asset) => (
                    <TableRow key={asset.id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(asset.id)}
                          onCheckedChange={() => toggleOne(asset.id)}
                          aria-label={`Select ${asset.asset_tag}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium text-mono">
                        {asset.asset_tag}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-mono">
                            {asset.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {[asset.brand, asset.model, asset.serial_number]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {asset.category_name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {asset.branch_name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {asset.department_name}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Badge
                            variant={ASSET_STATUS[asset.status].variant}
                            appearance="light"
                            size="sm"
                          >
                            {ASSET_STATUS[asset.status].label}
                          </Badge>
                          {asset.status === 'in_use' && asset.holder_name && (
                            <span className="text-xs text-muted-foreground">
                              {asset.holder_name}
                              {asset.holder_department_name
                                ? ` · ${asset.holder_department_name}`
                                : ''}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(asset.warranty_until)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" mode="icon">
                              <MoreVertical className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                              onClick={() => {
                                setQrAsset(asset);
                                setQrOpen(true);
                              }}
                            >
                              <QrCode className="size-4" />
                              QR label
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openEdit(asset)}>
                              <Pencil className="size-4" />
                              Edit asset
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <ConfirmDelete
                              title={`Delete ${asset.asset_tag}?`}
                              description="Its spec values are removed too. This cannot be undone."
                              onConfirm={() => remove.mutate(asset.id)}
                              trigger={
                                <DropdownMenuItem
                                  onSelect={(event) => event.preventDefault()}
                                  className="text-destructive"
                                >
                                  <Trash2 className="size-4" />
                                  Delete
                                </DropdownMenuItem>
                              }
                            />
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardTable>
          )}
        </Card>
      </Container>

      <AssetDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        asset={editing}
        onSubmit={handleSubmit}
        saving={create.isPending || update.isPending}
      />

      <QrDialog open={qrOpen} onOpenChange={setQrOpen} asset={qrAsset} />
    </Fragment>
  );
}
