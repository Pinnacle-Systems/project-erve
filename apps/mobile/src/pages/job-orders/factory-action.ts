import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type { ApiErrorResponse, ApiSuccessResponse, JobOrderDetail } from '@erve/types';
import { apiClient } from '../../lib/api-client.js';

export function factoryErrorCode(error: unknown): string | undefined {
  const code = isAxiosError<ApiErrorResponse>(error)
    ? error.response?.data?.error?.code
    : undefined;
  return typeof code === 'string' ? code : undefined;
}
export function factoryErrorMessage(error: unknown): string {
  if (factoryErrorCode(error) === 'STALE_VERSION')
    return 'This Job Order changed on another device. Refresh saved values and review your draft before continuing.';
  if (factoryErrorCode(error) === 'STALE_DISCLAIMER_REVISION')
    return 'Commercial terms changed. Refresh and acknowledge the current revision.';
  if (
    isAxiosError<ApiErrorResponse>(error) &&
    typeof error.response?.data?.error?.message === 'string'
  )
    return error.response.data.error.message;
  return 'The result could not be confirmed. Your input is retained. Retry safely to check the same request.';
}

/** A local response bridges standalone consumers; a new query snapshot always wins at equal version. */
export function useFactorySnapshot(job: JobOrderDetail) {
  const [snapshot, setSnapshot] = useState<{
    basedOn: JobOrderDetail;
    value: JobOrderDetail;
  } | null>(null);
  const current =
    snapshot?.basedOn === job && snapshot.value.version >= job.version ? snapshot.value : job;
  return [current, (value: JobOrderDetail) => setSnapshot({ basedOn: job, value })] as const;
}

/** Keeps the exact body/key for ambiguous retries and closes the same-frame double-tap window. */
export function useFactoryAction(
  id: string,
  action: string,
  onSaved?: (job: JobOrderDetail) => void,
) {
  const client = useQueryClient();
  const pending = useRef(false);
  const attempt = useRef<{ signature: string; body: object; key: string } | null>(null);
  const mutation = useMutation({
    mutationKey: ['factory-action', id],
    mutationFn: async (request: { body: object; key: string }) =>
      (
        await apiClient.post<ApiSuccessResponse<JobOrderDetail>>(
          `/job-orders/${id}/actions/${action}`,
          request.body,
          { headers: { 'Idempotency-Key': request.key } },
        )
      ).data.data,
    onSuccess: (job) => {
      client.setQueryData(['factory-task', id], job);
      void client.invalidateQueries({ queryKey: ['factory-tasks'] });
      onSaved?.(job);
    },
    onSettled: () => {
      pending.current = false;
    },
  });
  const submit = (body: object) => {
    if (pending.current) return;
    const signature = JSON.stringify(body);
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, body, key: `mobile:${action}:${id}:${crypto.randomUUID()}` };
    pending.current = true;
    mutation.mutate(attempt.current);
  };
  const retry = () => {
    if (attempt.current) submit(attempt.current.body);
  };
  const refresh = () =>
    client.fetchQuery({
      queryKey: ['factory-task', id],
      queryFn: async () =>
        (await apiClient.get<ApiSuccessResponse<JobOrderDetail>>(`/job-orders/${id}`)).data.data,
      staleTime: 0,
    });
  return { ...mutation, submit, retry, refresh };
}
