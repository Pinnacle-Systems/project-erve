import { describe, expect, it } from 'vitest';
import { transactionStore } from './transaction-store.js';

describe('transaction Store identity', () => {
  it('uses the persisted Store reference and frozen identity without reading a current master', () => {
    expect(
      transactionStore({
        id: 'destination-1',
        retailStoreId: 'store-1',
        storeCode: 'OLD-01',
        label: 'Original Store',
      }),
    ).toEqual({ storeKey: 'S:store-1', code: 'OLD-01', name: 'Original Store' });
  });
  it('keeps unmapped historical destinations distinct instead of attributing them to a Store', () => {
    expect(
      transactionStore({
        id: 'legacy-1',
        retailStoreId: null,
        storeCode: null,
        label: 'Historical shop',
      }),
    ).toEqual({ storeKey: 'D:legacy-1', code: null, name: 'Historical shop' });
    expect(transactionStore(null)).toBeNull();
  });
});
