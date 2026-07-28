import { Fragment, useState } from 'react';
import { Pencil, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { AppUser, Role } from '@/lib/api-types';
import { formatDateTime } from '@/lib/status';
import { useCrud } from '@/hooks/use-crud';
import {
  useBranches,
  usePermissionCatalogue,
  useRoles,
  useUsers,
} from '@/hooks/use-lookups';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Container } from '@/components/common/container';
import { ConfirmDelete } from '@/components/app/confirm-delete';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { RoleDialog, RoleFormValues } from './role-dialog';
import { UserDialog, UserFormValues } from './user-dialog';

export function UsersPage() {
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: roles } = useRoles();
  const { data: branches } = useBranches();
  const { data: catalogue } = usePermissionCatalogue();

  const userCrud = useCrud('/users', ['users'], 'User');
  const roleCrud = useCrud('/roles', ['roles'], 'Role');

  const [userDialog, setUserDialog] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [roleDialog, setRoleDialog] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);

  const submitUser = (values: UserFormValues) => {
    const body: Record<string, unknown> = {
      name: values.name.trim(),
      email: values.email.trim(),
      role_id: values.role_id || null,
      branch_id: values.branch_id === 'all' ? null : values.branch_id,
      job_title: values.job_title,
      phone: values.phone,
      is_active: values.is_active,
    };
    if (values.password) body.password = values.password;

    const done = { onSuccess: () => setUserDialog(false) };
    if (editingUser) {
      userCrud.update.mutate({ id: editingUser.id, body }, done);
    } else {
      userCrud.create.mutate(body, done);
    }
  };

  const submitRole = (values: RoleFormValues) => {
    const done = { onSuccess: () => setRoleDialog(false) };
    if (editingRole) {
      roleCrud.update.mutate({ id: editingRole.id, body: { ...values } }, done);
    } else {
      roleCrud.create.mutate({ ...values }, done);
    }
  };

  return (
    <Fragment>
      <PageHeader
        title="Users & Role Access"
        description="Accounts that can sign in, and what each role is allowed to do."
      />

      <Container>
        <Tabs defaultValue="users" className="space-y-5">
          <TabsList>
            <TabsTrigger value="users">
              Users
              {users?.length ? (
                <Badge variant="secondary" size="sm" className="ms-2">
                  {users.length}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="roles">
              Roles
              {roles?.length ? (
                <Badge variant="secondary" size="sm" className="ms-2">
                  {roles.length}
                </Badge>
              ) : null}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="users">
            <Card>
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <span className="text-sm font-medium text-mono">
                  User accounts
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingUser(null);
                    setUserDialog(true);
                  }}
                >
                  <UserPlus className="size-4" />
                  Add user
                </Button>
              </div>

              {usersLoading ? (
                <CardContent className="space-y-3 p-5">
                  {[0, 1, 2].map((key) => (
                    <Skeleton key={key} className="h-10 w-full" />
                  ))}
                </CardContent>
              ) : (
                <CardTable>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Unit</TableHead>
                        <TableHead className="w-32">Status</TableHead>
                        <TableHead className="w-48">Last sign in</TableHead>
                        <TableHead className="w-28" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users?.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-mono">
                                {user.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {user.email}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {user.role_name ? (
                              <Badge
                                variant="primary"
                                appearance="light"
                                size="sm"
                              >
                                {user.role_name}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {user.branch_name || 'All units'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={user.is_active ? 'success' : 'secondary'}
                              appearance="light"
                              size="sm"
                            >
                              {user.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {formatDateTime(user.last_login_at)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                mode="icon"
                                onClick={() => {
                                  setEditingUser(user);
                                  setUserDialog(true);
                                }}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <ConfirmDelete
                                title={`Delete ${user.name}?`}
                                onConfirm={() => userCrud.remove.mutate(user.id)}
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
          </TabsContent>

          <TabsContent value="roles">
            <div className="flex justify-end pb-5">
              <Button
                size="sm"
                onClick={() => {
                  setEditingRole(null);
                  setRoleDialog(true);
                }}
              >
                <Plus className="size-4" />
                Add role
              </Button>
            </div>

            {!roles?.length ? (
              <Card>
                <CardContent>
                  <EmptyState
                    icon={ShieldCheck}
                    title="No roles defined"
                    description="Create a role and pick its permissions."
                  />
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {roles.map((role) => (
                  <Card key={role.id}>
                    <CardContent className="flex flex-col gap-3 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col">
                          <span className="flex items-center gap-2 text-sm font-semibold text-mono">
                            <ShieldCheck className="size-4 text-primary" />
                            {role.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {role.description || 'No description'}
                          </span>
                        </div>
                        <Badge variant="secondary" size="sm">
                          {role.user_count ?? 0} users
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {role.permissions.includes('*') ? (
                          <Badge
                            variant="success"
                            appearance="light"
                            size="sm"
                          >
                            Full access
                          </Badge>
                        ) : role.permissions.length ? (
                          role.permissions.map((permission) => (
                            <Badge
                              key={permission}
                              variant="outline"
                              size="sm"
                              className="font-normal"
                            >
                              {permission}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            No permissions granted
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingRole(role);
                            setRoleDialog(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                        {!role.is_system && (
                          <ConfirmDelete
                            title={`Delete ${role.name}?`}
                            onConfirm={() => roleCrud.remove.mutate(role.id)}
                            trigger={
                              <Button variant="outline" size="sm" mode="icon">
                                <Trash2 className="size-3.5 text-destructive" />
                              </Button>
                            }
                          />
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Container>

      <UserDialog
        open={userDialog}
        onOpenChange={setUserDialog}
        user={editingUser}
        roles={roles ?? []}
        branches={branches ?? []}
        onSubmit={submitUser}
        saving={userCrud.create.isPending || userCrud.update.isPending}
      />

      <RoleDialog
        open={roleDialog}
        onOpenChange={setRoleDialog}
        role={editingRole}
        catalogue={catalogue ?? []}
        onSubmit={submitRole}
        saving={roleCrud.create.isPending || roleCrud.update.isPending}
      />
    </Fragment>
  );
}
