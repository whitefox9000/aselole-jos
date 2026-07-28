import { useEffect, useState } from 'react';
import { AssetSpecField, SpecFieldType } from '@/lib/api-types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Textarea } from '@/components/ui/textarea';

export interface SpecFieldValues {
  label: string;
  field_type: SpecFieldType;
  options: string;
  unit: string;
  is_required: boolean;
}

const FIELD_TYPES: Array<{ value: SpecFieldType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'select', label: 'Choice list' },
  { value: 'date', label: 'Date' },
  { value: 'textarea', label: 'Long text' },
];

const empty: SpecFieldValues = {
  label: '',
  field_type: 'text',
  options: '',
  unit: '',
  is_required: false,
};

/** Defines one hardware spec input for an asset category. */
export function SpecFieldDialog({
  open,
  onOpenChange,
  categoryName,
  field,
  onSubmit,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryName: string;
  field?: AssetSpecField | null;
  onSubmit: (values: SpecFieldValues) => void;
  saving: boolean;
}) {
  const [values, setValues] = useState<SpecFieldValues>(empty);

  useEffect(() => {
    if (!open) return;
    setValues(
      field
        ? {
            label: field.label,
            field_type: field.field_type,
            options: field.options?.join('\n') ?? '',
            unit: field.unit ?? '',
            is_required: !!field.is_required,
          }
        : empty,
    );
  }, [open, field]);

  const set = <K extends keyof SpecFieldValues>(
    key: K,
    value: SpecFieldValues[K],
  ) => setValues((prev) => ({ ...prev, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{field ? 'Edit spec field' : 'Add spec field'}</DialogTitle>
          <DialogDescription>
            Applies to every asset in {categoryName}.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-2">
            <Label>Field label</Label>
            <Input
              autoFocus
              value={values.label}
              placeholder="e.g. Processor, RAM, Storage Type"
              onChange={(event) => set('label', event.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Input type</Label>
              <Select
                value={values.field_type}
                onValueChange={(value) =>
                  set('field_type', value as SpecFieldType)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FIELD_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Unit (optional)</Label>
              <Input
                value={values.unit}
                placeholder="GB, W, inch…"
                onChange={(event) => set('unit', event.target.value)}
              />
            </div>
          </div>

          {values.field_type === 'select' && (
            <div className="space-y-2">
              <Label>Choices — one per line</Label>
              <Textarea
                rows={4}
                value={values.options}
                placeholder={'HDD\nSSD SATA\nSSD NVMe'}
                onChange={(event) => set('options', event.target.value)}
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <Checkbox
              id="spec-required"
              checked={values.is_required}
              onCheckedChange={(checked) => set('is_required', checked === true)}
            />
            <Label htmlFor="spec-required" className="cursor-pointer font-normal">
              Required when creating an asset
            </Label>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => onSubmit(values)}
            disabled={saving || !values.label.trim()}
          >
            {field ? 'Save field' : 'Add field'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
