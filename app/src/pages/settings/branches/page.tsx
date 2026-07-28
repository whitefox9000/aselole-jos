import { Fragment, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  ExternalLink,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { apiAsset } from '@/lib/api';
import { Branch } from '@/lib/api-types';
import { notifyError, notifySuccess } from '@/lib/notify';
import { useCrud } from '@/hooks/use-crud';
import { useBranches } from '@/hooks/use-lookups';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Container } from '@/components/common/container';
import { ConfirmDelete } from '@/components/app/confirm-delete';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { BranchDialog, BranchFormValues } from './branch-dialog';

interface ResyncPreview {
  total: number;
  changed: number;
  sample: Array<{ id: number; from: string; to: string }>;
}

export function BranchesPage() {
  const queryClient = useQueryClient();
  const { data: branches, isLoading } = useBranches();
  const { create, update, remove } = useCrud('/branches', ['branches'], 'Branch');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);

  // Code sync runs as preview -> confirm, because reissuing codes is not
  // something the user can undo.
  const [syncBranch, setSyncBranch] = useState<Branch | null>(null);
  const [preview, setPreview] = useState<ResyncPreview | null>(null);

  const resyncPath = (branch: Branch) =>
    `/branches/${branch.id}/asset-codes/resync`;

  const previewSync = useMutation({
    mutationFn: (branch: Branch) =>
      api
        .post<{ data: ResyncPreview }>(resyncPath(branch), { dry_run: true })
        .then((payload) => payload.data),
    onSuccess: (data, branch) => {
      setPreview(data);
      setSyncBranch(branch);
    },
    onError: (error) => notifyError(error),
  });

  const applySync = useMutation({
    mutationFn: (branch: Branch) =>
      api
        .post<{ data: { total: number; changed: number } }>(resyncPath(branch))
        .then((payload) => payload.data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      setSyncBranch(null);
      setPreview(null);
      notifySuccess(
        data.changed
          ? `${data.changed} asset code${data.changed > 1 ? 's' : ''} updated`
          : 'Every code already matches the format',
      );
    },
    onError: (error) => notifyError(error),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (branch: Branch) => {
    setEditing(branch);
    setDialogOpen(true);
  };

  const handleSubmit = (values: BranchFormValues) => {
    const done = { onSuccess: () => setDialogOpen(false) };
    if (editing) {
      update.mutate({ id: editing.id, body: values }, done);
    } else {
      create.mutate(values, done);
    }
  };

  return (
    <Fragment>
      <PageHeader
        title="Unit / Branch"
        description="Properties that own the assets in this system."
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" />
            Add branch
          </Button>
        }
      />

      <Container>
        {isLoading ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-52 w-full rounded-xl" />
            ))}
          </div>
        ) : !branches?.length ? (
          <Card>
            <CardContent>
              <EmptyState
                icon={Building2}
                title="No units yet"
                description="Add your first property branch. Every asset belongs to one."
                action={
                  <Button onClick={openCreate}>
                    <Plus className="size-4" />
                    Add branch
                  </Button>
                }
              />
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {branches.map((branch) => (
              <Card key={branch.id} className="overflow-hidden">
                <div
                  className="h-1.5 w-full"
                  style={{
                    background: `linear-gradient(90deg, ${branch.primary_color}, ${branch.secondary_color})`,
                  }}
                />
                <CardContent className="flex flex-col gap-4 p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {branch.logo_path ? (
                        <img
                          src={apiAsset(branch.logo_path)}
                          alt={branch.name}
                          className="size-full object-contain"
                        />
                      ) : (
                        <Building2 className="size-5 text-muted-foreground" />
                      )}
                    </span>
                    <div className="flex grow flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-mono">
                          {branch.name}
                        </span>
                        <Badge variant="secondary" size="sm">
                          {branch.code}
                        </Badge>
                      </div>
                      {branch.address && (
                        <span className="line-clamp-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="mt-0.5 size-3.5 shrink-0" />
                          {branch.address}
                        </span>
                      )}
                      {branch.phone && (
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="size-3.5" />
                          {branch.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span>
                      <strong className="text-mono">
                        {branch.asset_count ?? 0}
                      </strong>{' '}
                      assets
                    </span>
                    {branch.website && (
                      <a
                        href={branch.website}
                        target="_blank"
                        rel="noreferrer"
                        className="ms-auto flex items-center gap-1 hover:text-primary"
                      >
                        Website <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(branch)}
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        !branch.asset_code_format ||
                        !branch.asset_count ||
                        previewSync.isPending
                      }
                      title={
                        !branch.asset_code_format
                          ? 'Set an asset code format first'
                          : !branch.asset_count
                            ? 'This unit has no assets yet'
                            : 'Rebuild every asset code from the current format'
                      }
                      onClick={() => previewSync.mutate(branch)}
                    >
                      <RefreshCw className="size-3.5" />
                      Sync codes
                    </Button>
                    <ConfirmDelete
                      title={`Delete ${branch.name}?`}
                      description="Branches that already carry assets cannot be removed."
                      onConfirm={() => remove.mutate(branch.id)}
                      trigger={
                        <Button variant="outline" size="sm" mode="icon">
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Container>

      <Dialog
        open={!!syncBranch}
        onOpenChange={(open) => {
          if (!open) {
            setSyncBranch(null);
            setPreview(null);
          }
        }}
      >
        <DialogContent className="max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Sync asset codes</DialogTitle>
            <DialogDescription>
              Rebuilds every code in {syncBranch?.name} from its current format.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="max-h-[60vh] space-y-4 overflow-y-auto">
            {preview?.changed === 0 ? (
              <p className="text-sm text-muted-foreground">
                All {preview.total} codes already match the format. Nothing to
                do.
              </p>
            ) : (
              <>
                <p className="text-sm text-mono">
                  <strong>{preview?.changed}</strong> of {preview?.total} asset
                  codes will change.
                </p>

                <div className="divide-y divide-border rounded-lg border border-border">
                  {preview?.sample.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <span className="min-w-0 break-all font-mono text-muted-foreground line-through">
                        {row.from}
                      </span>
                      <span className="min-w-0 break-all text-end font-mono text-mono">
                        {row.to}
                      </span>
                    </div>
                  ))}
                </div>
                {preview && preview.changed > preview.sample.length && (
                  <p className="text-xs text-muted-foreground">
                    …and {preview.changed - preview.sample.length} more.
                  </p>
                )}

                <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-xs text-muted-foreground">
                  Numbering restarts from the oldest asset in each department
                  and category. Scanning still works — a QR label points at the
                  asset, not at its code — but the code{' '}
                  <strong className="text-mono">printed on stickers</strong>{' '}
                  becomes out of date, so reprint any labels you have already
                  applied. This cannot be undone.
                </div>
              </>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSyncBranch(null)}>
              Cancel
            </Button>
            <Button
              disabled={applySync.isPending || preview?.changed === 0}
              onClick={() => syncBranch && applySync.mutate(syncBranch)}
            >
              {applySync.isPending ? 'Syncing…' : 'Sync codes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BranchDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        branch={editing}
        onSubmit={handleSubmit}
        saving={create.isPending || update.isPending}
      />
    </Fragment>
  );
}
