import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/api-client.js';

type Contracts = {
  assignedTasks?: { version?: number; scope?: boolean; style?: boolean };
  qualityWork?: {
    version?: number;
    formCode?: boolean;
    activityId?: boolean;
    style?: boolean;
    readOnlyVisibility?: boolean;
  };
};
type Contract = keyof Contracts;
const ReadCheck = createContext<(signal?: AbortSignal) => Promise<void>>(async () => undefined);
export const useMobileReadCheck = () => useContext(ReadCheck);
function supports(value: Contracts | undefined, contract: Contract) {
  return contract === 'assignedTasks'
    ? value?.assignedTasks?.version === 1 && value.assignedTasks.scope === true && value.assignedTasks.style === true
    : value?.qualityWork?.version === 1 && value.qualityWork.formCode === true && value.qualityWork.activityId === true && value.qualityWork.style === true && value.qualityWork.readOnlyVisibility === true;
}
export function MobileContractRoute({
  contract,
  children,
}: {
  contract: keyof Contracts;
  children: ReactNode;
}) {
  const query = useQuery({
    queryKey: ['mobile-read-contracts'],
    queryFn: async () =>
      (await apiClient.get<{ data: Contracts }>('/job-orders/mobile-capabilities')).data.data,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const value = query.data;
  const supported = supports(value, contract);
  if (query.isPending || query.isFetching)
    return (
      <p role="status" className="p-4">
        Checking workflow compatibility…
      </p>
    );
  if (!supported || query.isError)
    return (
      <main className="space-y-3 p-4" role="alert">
        <h1 className="font-semibold">API update required</h1>
        <p>
          This workflow requires a compatible server. Results are unavailable until compatibility
          can be verified.
        </p>
        <button
          className="min-h-11 rounded-lg border border-border px-4"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          Check again
        </button>
      </main>
    );
  return <ReadCheck.Provider value={async (signal) => {
    let current: Contracts | undefined;
    try { current = (await apiClient.get<{data:Contracts}>('/job-orders/mobile-capabilities', {signal})).data.data; }
    catch { throw new Error('API update required or compatibility unavailable. Scoped results were not loaded.'); }
    if (!supports(current, contract)) throw new Error('API update required. Scoped results were not loaded.');
  }}>{children}</ReadCheck.Provider>;
}
