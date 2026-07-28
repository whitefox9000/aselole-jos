import { useEffect, useState } from 'react';
import { PermissionGroup, Role } from '@/lib/api-types';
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
import { Switch } from '@/components/ui/switch';

export interface RoleFormValues {
  name: string;
  description: string;
  permissions: string[];
}

export function RoleDialog({
  open,
  onOpenChange,
  role,
  catalogue,
  onSubmit,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role?: Role | null;
  catalogue: PermissionGroup[];
  onSubmit: (values: RoleFormValues) => void;
  saving: boolean;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);

  const fullAccess = permissions.includes('*');

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? '');
    setDescription(role?.description ?? '');
    setPermissions(role?.permissions ?? []);
  }, [open, role]);

  const toggle = (key: string, checked: boolean) =>
    setPermissions((prev) =>
      checked ? [...new Set([...prev, key])] : prev.filter((p) => p !== key),
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{role ? 'Edit role' : 'Add role'}</DialogTitle>
          <DialogDescription>
            Tick the actions this role is allowed to perform.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="max-h-[60vh] space-y-4 overflow-y-auto">
          <div className="space-y-2">
            <Label>Role name</Label>
            <Input
              autoFocus
              value={name}
              placeholder="e.g. IT Staff"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div className="flex flex-col">
              <span className="text-sm font-medium text-mono">Full access</span>
              <span className="text-xs text-muted-foreground">
                Grants every permission, now and in the future.
              </span>
            </div>
            <Switch
              checked={fullAccess}
              onCheckedChange={(checked) =>
                setPermissions(checked ? ['*'] : [])
              }
            />
          </div>

          {!fullAccess &&
            catalogue.map((group) => (
              <div key={group.group} className="space-y-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {group.group}
                </span>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {group.items.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm"
                    >
                      <Checkbox
                        checked={permissions.includes(item.key)}
                        onCheckedChange={(checked) =>
                          toggle(item.key, checked === true)
                        }
                      />
                      <span className="text-accent-foreground">
                        {item.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => onSubmit({ name, description, permissions })}
            disabled={saving || !name.trim()}
          >
            {role ? 'Save role' : 'Add role'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
