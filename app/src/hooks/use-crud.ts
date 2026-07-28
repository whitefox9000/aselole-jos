import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { notifyError, notifySuccess } from '@/lib/notify';

type Body = Record<string, unknown>;

/**
 * Create / update / delete mutations for a REST resource, wired to the
 * Metronic snackbar and the react-query cache.
 */
export function useCrud(resource: string, queryKey: unknown[], label: string) {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey });
    // The overview counters are derived from the asset table.
    queryClient.invalidateQueries({ queryKey: ['assets', 'summary'] });
  };

  const create = useMutation({
    mutationFn: (body: Body) => api.post(`${resource}`, body),
    onSuccess: () => {
      invalidate();
      notifySuccess(`${label} created`);
    },
    onError: (error) => notifyError(error),
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: number | string; body: Body }) =>
      api.put(`${resource}/${id}`, body),
    onSuccess: () => {
      invalidate();
      notifySuccess(`${label} updated`);
    },
    onError: (error) => notifyError(error),
  });

  const remove = useMutation({
    mutationFn: (id: number | string) => api.delete(`${resource}/${id}`),
    onSuccess: () => {
      invalidate();
      notifySuccess(`${label} deleted`);
    },
    onError: (error) => notifyError(error),
  });

  return { create, update, remove, invalidate };
}
