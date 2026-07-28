import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Asset, AssetStatus } from '@/lib/api-types';
import { ASSET_STATUS, ASSET_STATUS_ORDER } from '@/lib/status';
import {
  useAssetCategories,
  useBranches,
  useDepartments,
} from '@/hooks/use-lookups';
import { Button } from '@/components/ui/button';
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
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';

export interface AssetFormValues {
  name: string;
  branch_id: string;
  category_id: string;
  department_id: string;
  status: AssetStatus;
  holder_name: string;
  holder_department_id: string;
  brand: string;
  model: string;
  serial_number: string;
  location: string;
  purchase_date: string;
  purchase_cost: string;
  warranty_until: string;
  notes: string;
  specs: Record<string, string>;
}

const NONE = 'none';

const empty: AssetFormValues = {
  name: '',
  branch_id: '',
  category_id: '',
  department_id: '',
  status: 'available',
  holder_name: '',
  holder_department_id: NONE,
  brand: '',
  model: '',
  serial_number: '',
  location: '',
  purchase_date: '',
  purchase_cost: '',
  warranty_until: '',
  notes: '',
  specs: {},
};

export function AssetDialog({
  open,
  onOpenChange,
  asset,
  onSubmit,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset?: Asset | null;
  onSubmit: (values: AssetFormValues) => void;
  saving: boolean;
}) {
  const { data: branches } = useBranches();
  const { data: categories } = useAssetCategories();
  const { data: departments } = useDepartments();

  const [values, setValues] = useState<AssetFormValues>(empty);

  useEffect(() => {
    if (!open) return;
    setValues(
      asset
        ? {
            name: asset.name,
            branch_id: String(asset.branch_id),
            category_id: String(asset.category_id),
            department_id: String(asset.department_id),
            status: asset.status,
            holder_name: asset.holder_name ?? '',
            holder_department_id: asset.holder_department_id
              ? String(asset.holder_department_id)
              : NONE,
            brand: asset.brand ?? '',
            model: asset.model ?? '',
            serial_number: asset.serial_number ?? '',
            location: asset.location ?? '',
            purchase_date: asset.purchase_date ?? '',
            purchase_cost: asset.purchase_cost ?? '',
            warranty_until: asset.warranty_until ?? '',
            notes: asset.notes ?? '',
            specs: Object.fromEntries(
              (asset.specs ?? []).map((spec) => [
                String(spec.field_id),
                spec.value,
              ]),
            ),
          }
        : empty,
    );
  }, [open, asset]);

  const set = <K extends keyof AssetFormValues>(
    key: K,
    value: AssetFormValues[K],
  ) => setValues((prev) => ({ ...prev, [key]: value }));

  const specFields = useMemo(
    () =>
      categories?.find(
        (category) => String(category.id) === values.category_id,
      )?.fields ?? [],
    [categories, values.category_id],
  );

  const valid =
    values.name.trim() &&
    values.branch_id &&
    values.category_id &&
    values.department_id;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[680px]">
        <DialogHeader>
          <DialogTitle>{asset ? 'Edit asset' : 'Add asset'}</DialogTitle>
          <DialogDescription>
            {asset
              ? `${asset.asset_tag} — the QR code stays the same; the asset code is rebuilt if you move it to another unit, department or category.`
              : 'The asset code and QR code are generated on save.'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="max-h-[70vh] space-y-4 overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Asset name *</Label>
              <Input
                value={values.name}
                placeholder="e.g. Front Office PC 1"
                onChange={(event) => set('name', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Unit / branch *</Label>
              <Select
                value={values.branch_id}
                onValueChange={(value) => set('branch_id', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a unit" />
                </SelectTrigger>
                <SelectContent>
                  {branches?.map((branch) => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Asset category *</Label>
              <Select
                value={values.category_id}
                onValueChange={(value) => {
                  set('category_id', value);
                  set('specs', {});
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map((category) => (
                    <SelectItem key={category.id} value={String(category.id)}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Owning department *</Label>
              <Select
                value={values.department_id}
                onValueChange={(value) => set('department_id', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a department" />
                </SelectTrigger>
                <SelectContent>
                  {departments?.map((department) => (
                    <SelectItem
                      key={department.id}
                      value={String(department.id)}
                    >
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">
                {asset
                  ? 'Changing this rebuilds the asset code and renumbers both departments.'
                  : 'Feeds the asset code.'}
              </span>
            </div>
            <div className="space-y-2">
              <Label>Operational use</Label>
              <Select
                value={values.status}
                onValueChange={(value) => set('status', value as AssetStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASSET_STATUS_ORDER.map((status) => (
                    <SelectItem key={status} value={status}>
                      {ASSET_STATUS[status].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {values.status === 'in_use' && (
            <div className="grid gap-4 rounded-lg border border-border p-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Used by *</Label>
                <Input
                  value={values.holder_name}
                  placeholder="Person's name"
                  onChange={(event) => set('holder_name', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Their department</Label>
                <Select
                  value={values.holder_department_id}
                  onValueChange={(value) => set('holder_department_id', value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Not set" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Not set</SelectItem>
                    {departments?.map((department) => (
                      <SelectItem
                        key={department.id}
                        value={String(department.id)}
                      >
                        {department.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Brand</Label>
              <Input
                value={values.brand}
                onChange={(event) => set('brand', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Model</Label>
              <Input
                value={values.model}
                onChange={(event) => set('model', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Serial number</Label>
              <Input
                value={values.serial_number}
                onChange={(event) => set('serial_number', event.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <Label>Location</Label>
              <Input
                value={values.location}
                placeholder="Room / area"
                onChange={(event) => set('location', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Purchase date</Label>
              <Input
                type="date"
                value={values.purchase_date}
                onChange={(event) => set('purchase_date', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Purchase cost</Label>
              <Input
                type="number"
                min={0}
                value={values.purchase_cost}
                onChange={(event) => set('purchase_cost', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Warranty until</Label>
              <Input
                type="date"
                value={values.warranty_until}
                onChange={(event) => set('warranty_until', event.target.value)}
              />
            </div>
          </div>

          {values.category_id && (
            <Fragmented
              title="Hardware specification"
              hint={
                specFields.length
                  ? 'Fields come from this category’s spec sheet.'
                  : 'This category has no spec fields yet — add them in Settings → Asset Category & Specs.'
              }
            >
              {specFields.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {specFields.map((field) => {
                    const value = values.specs[String(field.id)] ?? '';
                    const onChange = (next: string) =>
                      set('specs', {
                        ...values.specs,
                        [String(field.id)]: next,
                      });

                    return (
                      <div key={field.id} className="space-y-2">
                        <Label>
                          {field.label}
                          {field.unit ? ` (${field.unit})` : ''}
                          {field.is_required ? ' *' : ''}
                        </Label>
                        {field.field_type === 'select' ? (
                          <Select value={value} onValueChange={onChange}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select…" />
                            </SelectTrigger>
                            <SelectContent>
                              {field.options?.map((option) => (
                                <SelectItem key={option} value={option}>
                                  {option}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : field.field_type === 'textarea' ? (
                          <Textarea
                            rows={2}
                            value={value}
                            onChange={(event) => onChange(event.target.value)}
                          />
                        ) : (
                          <Input
                            type={
                              field.field_type === 'number'
                                ? 'number'
                                : field.field_type === 'date'
                                  ? 'date'
                                  : 'text'
                            }
                            value={value}
                            onChange={(event) => onChange(event.target.value)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Fragmented>
          )}

          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={values.notes}
              onChange={(event) => set('notes', event.target.value)}
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => onSubmit(values)} disabled={saving || !valid}>
            {asset ? 'Save changes' : 'Add asset'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Small titled section used inside the asset form. */
function Fragmented({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <Separator />
      <div className="flex flex-col">
        <span className="text-xs font-semibold uppercase tracking-wide text-mono">
          {title}
        </span>
        {hint && (
          <span className="text-xs text-muted-foreground">{hint}</span>
        )}
      </div>
      {children}
    </div>
  );
}
