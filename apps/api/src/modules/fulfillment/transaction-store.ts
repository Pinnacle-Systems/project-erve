interface Destination {
  id: string;
  retailStoreId: string | null;
  storeCode: string | null;
  label: string | null;
}

export const transactionDestinationSelect = {
  id: true,
  retailStoreId: true,
  storeCode: true,
  label: true,
} as const;

export function transactionStore(destination: Destination | null) {
  if (!destination) return null;
  const { id, retailStoreId, storeCode, label } = destination;
  return {
    storeKey: retailStoreId ? `S:${retailStoreId}` : `D:${id}`,
    code: storeCode,
    name: label || storeCode || 'Unnamed destination',
  };
}
