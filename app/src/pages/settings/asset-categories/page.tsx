import { Fragment, useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  HardDrive,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { AssetCategory, AssetSpecField } from '@/lib/api-types';
import { notifyError, notifySuccess } from '@/lib/notify';
import { useCrud } from '@/hooks/use-crud';
import { useAssetCategories } from '@/hooks/use-lookups';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sortable,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';
import { Container } from '@/components/common/container';
import { ConfirmDelete } from '@/components/app/confirm-delete';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { SpecFieldDialog, SpecFieldValues } from './spec-field-dialog';

const QUERY_KEY = ['asset-categories'];
const NO_COPY = 'none';

const TYPE_LABEL: Record<string, string> = {
  text: 'Text',
  number: 'Number',
  select: 'Choice list',
  date: 'Date',
  textarea: 'Long text',
};

function CategoryCard({
  category,
  otherCategories,
}: {
  category: AssetCategory;
  otherCategories: AssetCategory[];
}) {
  const queryClient = useQueryClient();
  const { update, remove } = useCrud('/asset-categories', QUERY_KEY, 'Category');
  const [fieldDialogOpen, setFieldDialogOpen] = useState(false);
  const [editingField, setEditingField] = useState<AssetSpecField | null>(null);
  const [copySource, setCopySource] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(category.name);
  const [editPrefix, setEditPrefix] = useState(category.prefix ?? '');

  const openEdit = () => {
    setEditName(category.name);
    setEditPrefix(category.prefix ?? '');
    setEditOpen(true);
  };

  const saveCategory = () => {
    if (!editName.trim()) return;
    update.mutate(
      {
        id: category.id,
        body: {
          name: editName.trim(),
          prefix: editPrefix.trim(),
          // Carried through so renaming cannot quietly reset either of these.
          sort_order: category.sort_order,
          is_active: category.is_active,
        },
      },
      { onSuccess: () => setEditOpen(false) },
    );
  };

  // Local copy so a drag reorders the list instantly, before the API replies.
  const [fields, setFields] = useState(category.fields);
  useEffect(() => setFields(category.fields), [category.fields]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ['assets'] });
  };

  const reorder = useMutation({
    mutationFn: (ids: number[]) =>
      api.patch(`/asset-categories/${category.id}/fields/order`, { ids }),
    onSuccess: () => {
      invalidate();
      notifySuccess('Spec field order saved');
    },
    onError: (error) => {
      setFields(category.fields); // put the list back the way it was
      notifyError(error);
    },
  });

  const handleReorder = (next: AssetSpecField[]) => {
    setFields(next);
    reorder.mutate(next.map((field) => field.id));
  };

  /** Move one field up or down by a single position. */
  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[index], next[target]] = [next[target], next[index]];
    handleReorder(next);
  };

  const saveField = useMutation({
    mutationFn: (values: SpecFieldValues) => {
      const body = {
        label: values.label.trim(),
        field_type: values.field_type,
        options: values.options,
        unit: values.unit,
        is_required: values.is_required,
      };
      return editingField
        ? api.put(`/asset-categories/fields/${editingField.id}`, body)
        : api.post(`/asset-categories/${category.id}/fields`, body);
    },
    onSuccess: () => {
      invalidate();
      setFieldDialogOpen(false);
      notifySuccess(editingField ? 'Spec field updated' : 'Spec field added');
    },
    onError: (error) => notifyError(error),
  });

  const copyFields = useMutation({
    mutationFn: (sourceId: string) =>
      api.post<{ data: { copied: number; skipped: number } }>(
        `/asset-categories/${category.id}/fields/copy`,
        { source_id: Number(sourceId) },
      ),
    onSuccess: (result) => {
      invalidate();
      setCopySource('');
      const { copied, skipped } = result.data;
      notifySuccess(
        copied
          ? `${copied} spec field${copied > 1 ? 's' : ''} copied${
              skipped ? `, ${skipped} already here` : ''
            }`
          : 'Every field from that category is already here',
      );
    },
    onError: (error) => notifyError(error),
  });

  const deleteField = useMutation({
    mutationFn: (id: number) => api.delete(`/asset-categories/fields/${id}`),
    onSuccess: () => {
      invalidate();
      notifySuccess('Spec field removed');
    },
    onError: (error) => notifyError(error),
  });

  return (
    // min-w-0: as a grid item the card defaults to min-width:auto, so a long
    // choice list ("Windows 10, Windows 11, …") sets a min-content width that
    // pushes the whole page wider than a phone screen instead of truncating.
    <Card className="min-w-0">
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-xs uppercase tracking-wide">
          <HardDrive className="size-4 text-primary" />
          {category.name}
          {category.prefix && (
            <Badge variant="secondary" size="sm">
              {category.prefix}
            </Badge>
          )}
        </CardTitle>
        <div className="flex items-center gap-1">
          <Badge variant="outline" size="sm">
            {category.asset_count ?? 0} assets
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            mode="icon"
            title="Rename category"
            onClick={openEdit}
          >
            <Pencil className="size-4" />
          </Button>
          <ConfirmDelete
            title={`Delete ${category.name}?`}
            description="Its spec fields go with it. Categories in use by an asset cannot be deleted."
            onConfirm={() => remove.mutate(category.id)}
            trigger={
              <Button variant="ghost" size="sm" mode="icon">
                <Trash2 className="size-4 text-destructive" />
              </Button>
            }
          />
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Hardware spec fields
          </span>
          {fields.length > 1 && (
            <span className="text-[11px] text-muted-foreground">
              Drag <GripVertical className="inline size-3" /> or use the arrows
              to reorder
            </span>
          )}
        </div>

        {fields.length ? (
          <Sortable
            value={fields}
            onValueChange={handleReorder}
            getItemValue={(field) => String(field.id)}
            className="divide-y divide-border rounded-lg border border-border"
          >
            {fields.map((field, index) => (
              <SortableItem
                key={field.id}
                value={String(field.id)}
                className="flex items-center justify-between gap-2 bg-background px-2 py-2 first:rounded-t-lg last:rounded-b-lg"
              >
                <SortableItemHandle className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <GripVertical className="size-4" />
                </SortableItemHandle>

                <div className="flex min-w-0 grow flex-col">
                  <span className="truncate text-sm text-mono">
                    {field.label}
                    {field.unit ? (
                      <span className="text-muted-foreground"> ({field.unit})</span>
                    ) : null}
                    {field.is_required ? (
                      <span className="text-destructive"> *</span>
                    ) : null}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {TYPE_LABEL[field.field_type]}
                    {field.options?.length
                      ? ` — ${field.options.join(', ')}`
                      : ''}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    mode="icon"
                    title="Move up"
                    aria-label={`Move ${field.label} up`}
                    disabled={index === 0 || reorder.isPending}
                    onClick={() => moveField(index, -1)}
                  >
                    <ChevronUp className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    mode="icon"
                    title="Move down"
                    aria-label={`Move ${field.label} down`}
                    disabled={index === fields.length - 1 || reorder.isPending}
                    onClick={() => moveField(index, 1)}
                  >
                    <ChevronDown className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    mode="icon"
                    title="Edit field"
                    onClick={() => {
                      setEditingField(field);
                      setFieldDialogOpen(true);
                    }}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <ConfirmDelete
                    title={`Remove ${field.label}?`}
                    description="Values already stored for this field are deleted too."
                    onConfirm={() => deleteField.mutate(field.id)}
                    trigger={
                      <Button variant="ghost" size="sm" mode="icon">
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    }
                  />
                </div>
              </SortableItem>
            ))}
          </Sortable>
        ) : (
          <div className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
            No spec fields yet. Add the ones you record for this category —
            Processor, RAM, Storage Type, PSU, Monitor…
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingField(null);
              setFieldDialogOpen(true);
            }}
          >
            <Plus className="size-4" />
            Add spec field
          </Button>

          {otherCategories.length > 0 && (
            <>
              <Select value={copySource} onValueChange={setCopySource}>
                <SelectTrigger size="sm" className="w-44">
                  <SelectValue placeholder="Copy fields from…" />
                </SelectTrigger>
                <SelectContent>
                  {otherCategories.map((other) => (
                    <SelectItem key={other.id} value={String(other.id)}>
                      {other.name} ({other.fields.length})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                disabled={!copySource || copyFields.isPending}
                onClick={() => copyFields.mutate(copySource)}
              >
                <Copy className="size-4" />
                Copy
              </Button>
            </>
          )}
        </div>
      </CardContent>

      <SpecFieldDialog
        open={fieldDialogOpen}
        onOpenChange={setFieldDialogOpen}
        categoryName={category.name}
        field={editingField}
        saving={saveField.isPending}
        onSubmit={(values) => saveField.mutate(values)}
      />

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Edit asset category</DialogTitle>
            <DialogDescription>
              Renaming leaves the spec fields and any existing asset codes as
              they are.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label>Category name</Label>
              <Input
                autoFocus
                value={editName}
                placeholder="e.g. Desktop PC"
                onChange={(event) => setEditName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Asset tag prefix</Label>
              <Input
                value={editPrefix}
                placeholder="PC"
                onChange={(event) =>
                  setEditPrefix(event.target.value.toUpperCase())
                }
              />
              <span className="text-xs text-muted-foreground">
                Used by the {'{category}'} token and by units with no code
                format. Codes already issued keep the old prefix.
              </span>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={saveCategory}
              disabled={update.isPending || !editName.trim()}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function AssetCategoriesPage() {
  const { data: categories, isLoading } = useAssetCategories();
  const { create } = useCrud('/asset-categories', QUERY_KEY, 'Category');

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [copyFrom, setCopyFrom] = useState(NO_COPY);

  const submit = () => {
    if (!name.trim()) return;
    create.mutate(
      {
        name: name.trim(),
        prefix: prefix.trim(),
        copy_fields_from: copyFrom === NO_COPY ? null : Number(copyFrom),
      },
      {
        onSuccess: () => {
          setOpen(false);
          setName('');
          setPrefix('');
          setCopyFrom(NO_COPY);
        },
      },
    );
  };

  return (
    <Fragment>
      <PageHeader
        title="Asset Category & Specs"
        description="Each category carries its own hardware spec sheet."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Add category
          </Button>
        }
      />

      <Container>
        {isLoading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[0, 1].map((key) => (
              <Skeleton key={key} className="h-64 w-full rounded-xl" />
            ))}
          </div>
        ) : !categories?.length ? (
          <Card>
            <CardContent>
              <EmptyState
                icon={Boxes}
                title="No asset categories yet"
                description="Create a category such as Desktop PC, then define the spec fields it should collect."
                action={
                  <Button onClick={() => setOpen(true)}>
                    <Plus className="size-4" />
                    Add category
                  </Button>
                }
              />
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {categories.map((category) => (
              <CategoryCard
                key={category.id}
                category={category}
                otherCategories={categories.filter(
                  (other) => other.id !== category.id && other.fields.length > 0,
                )}
              />
            ))}
          </div>
        )}
      </Container>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Add asset category</DialogTitle>
            <DialogDescription>
              The tag prefix builds asset numbers, e.g. PC-0001.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label>Category name</Label>
              <Input
                autoFocus
                value={name}
                placeholder="e.g. Desktop PC"
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Asset tag prefix</Label>
              <Input
                value={prefix}
                placeholder="PC"
                onChange={(event) => setPrefix(event.target.value.toUpperCase())}
              />
            </div>
            <div className="space-y-2">
              <Label>Copy spec fields from</Label>
              <Select value={copyFrom} onValueChange={setCopyFrom}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_COPY}>Start empty</SelectItem>
                  {(categories ?? [])
                    .filter((category) => category.fields.length > 0)
                    .map((category) => (
                      <SelectItem key={category.id} value={String(category.id)}>
                        {category.name} ({category.fields.length} fields)
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">
                Duplicates that category's spec sheet, which you can then adjust.
              </span>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={create.isPending || !name.trim()}>
              Add category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Fragment>
  );
}
