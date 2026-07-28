import { Fragment, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Department } from '@/lib/api-types';
import { useCrud } from '@/hooks/use-crud';
import { useDepartments } from '@/hooks/use-lookups';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTable } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

export function DepartmentsPage() {
  const { data: departments, isLoading } = useDepartments();
  const { create, update, remove } = useCrud(
    '/departments',
    ['departments'],
    'Department',
  );

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setCode(editing?.code ?? '');
  }, [open, editing]);

  const submit = () => {
    if (!name.trim()) return;
    const body = { name: name.trim(), code: code.trim() };
    const done = { onSuccess: () => setOpen(false) };
    if (editing) {
      update.mutate({ id: editing.id, body }, done);
    } else {
      create.mutate(body, done);
    }
  };

  return (
    <Fragment>
      <PageHeader
        title="Departments"
        description="Used to record which department holds an asset."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="size-4" />
            Add department
          </Button>
        }
      />

      <Container>
        <Card>
          {isLoading ? (
            <CardContent className="space-y-3 p-5">
              {[0, 1, 2].map((key) => (
                <Skeleton key={key} className="h-10 w-full" />
              ))}
            </CardContent>
          ) : !departments?.length ? (
            <CardContent>
              <EmptyState
                icon={Users}
                title="No departments yet"
                description="Add the departments that hold assets, e.g. Front Office, Housekeeping, Finance."
                action={
                  <Button
                    onClick={() => {
                      setEditing(null);
                      setOpen(true);
                    }}
                  >
                    <Plus className="size-4" />
                    Add department
                  </Button>
                }
              />
            </CardContent>
          ) : (
            <CardTable>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Department</TableHead>
                    <TableHead className="w-32">Code</TableHead>
                    <TableHead className="w-28 text-end">Assets</TableHead>
                    <TableHead className="w-28" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {departments.map((department) => (
                    <TableRow key={department.id}>
                      <TableCell className="font-medium text-mono">
                        {department.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {department.code || '—'}
                      </TableCell>
                      <TableCell className="text-end">
                        {department.asset_count ?? 0}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            mode="icon"
                            onClick={() => {
                              setEditing(department);
                              setOpen(true);
                            }}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <ConfirmDelete
                            title={`Delete ${department.name}?`}
                            onConfirm={() => remove.mutate(department.id)}
                            trigger={
                              <Button variant="ghost" size="sm" mode="icon">
                                <Trash2 className="size-3.5 text-destructive" />
                              </Button>
                            }
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardTable>
          )}
        </Card>
      </Container>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit department' : 'Add department'}
            </DialogTitle>
            <DialogDescription>
              Departments appear in the asset holder details.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                autoFocus
                value={name}
                placeholder="e.g. Front Office"
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Code (optional)</Label>
              <Input
                value={code}
                placeholder="FO"
                onChange={(event) => setCode(event.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              disabled={create.isPending || update.isPending || !name.trim()}
            >
              {editing ? 'Save changes' : 'Add department'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Fragment>
  );
}
