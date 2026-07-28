import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api';
import {
  AppUser,
  AssetCategory,
  Branch,
  Department,
  PermissionGroup,
  Role,
} from '@/lib/api-types';

/** Shared reference data used across the asset and settings screens. */

export const useBranches = () =>
  useQuery({
    queryKey: ['branches'],
    queryFn: () => api.get<{ data: Branch[] }>('/branches').then(unwrap),
  });

export const useDepartments = () =>
  useQuery({
    queryKey: ['departments'],
    queryFn: () => api.get<{ data: Department[] }>('/departments').then(unwrap),
  });

export const useAssetCategories = () =>
  useQuery({
    queryKey: ['asset-categories'],
    queryFn: () =>
      api.get<{ data: AssetCategory[] }>('/asset-categories').then(unwrap),
  });

export const useAssignableUsers = () =>
  useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: () =>
      api
        .get<{ data: Array<{ id: number; name: string; email: string }> }>(
          '/users/assignable',
        )
        .then(unwrap),
  });

export const useUsers = () =>
  useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<{ data: AppUser[] }>('/users').then(unwrap),
  });

export const useRoles = () =>
  useQuery({
    queryKey: ['roles'],
    queryFn: () => api.get<{ data: Role[] }>('/roles').then(unwrap),
  });

export const usePermissionCatalogue = () =>
  useQuery({
    queryKey: ['roles', 'permissions'],
    queryFn: () =>
      api
        .get<{ data: PermissionGroup[] }>('/roles/permissions')
        .then(unwrap),
    staleTime: Infinity,
  });
