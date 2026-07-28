import { useEffect, useState } from 'react';
import { AppUser, Branch, Role } from '@/lib/api-types';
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
import { Switch } from '@/components/ui/switch';

export interface UserFormValues {
  name: string;
  email: string;
  password: string;
  role_id: string;
  branch_id: string;
  job_title: string;
  phone: string;
  is_active: boolean;
}

const empty: UserFormValues = {
  name: '',
  email: '',
  password: '',
  role_id: '',
  branch_id: 'all',
  job_title: '',
  phone: '',
  is_active: true,
};

export function UserDialog({
  open,
  onOpenChange,
  user,
  roles,
  branches,
  onSubmit,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: AppUser | null;
  roles: Role[];
  branches: Branch[];
  onSubmit: (values: UserFormValues) => void;
  saving: boolean;
}) {
  const [values, setValues] = useState<UserFormValues>(empty);

  useEffect(() => {
    if (!open) return;
    setValues(
      user
        ? {
            name: user.name,
            email: user.email,
            password: '',
            role_id: user.role_id ? String(user.role_id) : '',
            branch_id: user.branch_id ? String(user.branch_id) : 'all',
            job_title: user.job_title ?? '',
            phone: user.phone ?? '',
            is_active: !!user.is_active,
          }
        : empty,
    );
  }, [open, user]);

  const set = <K extends keyof UserFormValues>(
    key: K,
    value: UserFormValues[K],
  ) => setValues((prev) => ({ ...prev, [key]: value }));

  const valid =
    values.name.trim() &&
    values.email.trim() &&
    (user ? true : values.password.length >= 8);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{user ? 'Edit user' : 'Add user'}</DialogTitle>
          <DialogDescription>
            The role decides which modules this person can open.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Full name</Label>
              <Input
                autoFocus
                value={values.name}
                onChange={(event) => set('name', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={values.email}
                onChange={(event) => set('email', event.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>
              {user ? 'New password (leave blank to keep)' : 'Password'}
            </Label>
            <Input
              type="password"
              autoComplete="new-password"
              value={values.password}
              placeholder="At least 8 characters"
              onChange={(event) => set('password', event.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={values.role_id}
                onValueChange={(value) => set('role_id', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={String(role.id)}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Unit / branch</Label>
              <Select
                value={values.branch_id}
                onValueChange={(value) => set('branch_id', value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All units</SelectItem>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Job title</Label>
              <Input
                value={values.job_title}
                onChange={(event) => set('job_title', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={values.phone}
                onChange={(event) => set('phone', event.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div className="flex flex-col">
              <span className="text-sm font-medium text-mono">Active</span>
              <span className="text-xs text-muted-foreground">
                Inactive users cannot sign in.
              </span>
            </div>
            <Switch
              checked={values.is_active}
              onCheckedChange={(checked) => set('is_active', checked)}
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => onSubmit(values)} disabled={saving || !valid}>
            {user ? 'Save changes' : 'Add user'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
