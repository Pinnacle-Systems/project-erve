const size = (sizeId, sizeCode) => ({ sizeId, sizeCode, sizeLabel: sizeCode, active: true });
const position = {
  actualSoldQuantity: 2,
  returnedQuantity: 1,
  approvedAwaitingReceiptQuantity: 2,
  pendingRequestedQuantity: 3,
  remainingWithDistributor: 9,
  availableForActualSale: 7,
  availableForNewReturn: 4,
};
const cell = (attestedReceivedQuantity, saleReturn) => ({ attestedReceivedQuantity, saleReturn });
const tee = {
  styleId: 'tee',
  cardKey: 'tee:SALE_RETURN',
  styleNumber: 'FIX-001',
  styleName: 'River tee',
  primaryImage: null,
  purchaseMode: 'SALE_RETURN',
  sizes: [size('kid', '4Y'), size('adult', 'XXL'), size('zero', '6Y')],
  cells: {
    kid: cell(12, position),
    adult: cell(3, {
      ...position,
      actualSoldQuantity: 1,
      returnedQuantity: 0,
      approvedAwaitingReceiptQuantity: 0,
      pendingRequestedQuantity: 1,
      remainingWithDistributor: 2,
      availableForActualSale: 2,
      availableForNewReturn: 1,
    }),
    zero: cell(1, {
      ...position,
      actualSoldQuantity: 1,
      returnedQuantity: 0,
      approvedAwaitingReceiptQuantity: 0,
      pendingRequestedQuantity: 0,
      remainingWithDistributor: 0,
      availableForActualSale: 0,
      availableForNewReturn: 0,
    }),
  },
};
const north = { storeKey: 'S:north', mapped: true, name: 'Fixture North Store', code: 'NORTH' };
const south = { storeKey: 'S:south', mapped: true, name: 'Fixture South Store', code: 'SOUTH' };
const stores = [
  { ...north, styles: [tee] },
  {
    ...south,
    styles: [
      {
        ...tee,
        styleId: 'shirt',
        cardKey: 'shirt:OUTRIGHT',
        styleNumber: 'FIX-002',
        styleName: 'Creek shirt',
        purchaseMode: 'OUTRIGHT',
      },
    ],
  },
];
const line = (id, dispatch, requestedQuantity) => ({
  id,
  erveDispatch: { erveDispatchNumber: dispatch },
  saleOrderNumber: 'FIX-ORDER-01',
  styleNumber: 'FIX-001',
  styleId: 'tee',
  styleName: 'River tee',
  sizeCode: '4Y',
  sizeId: 'kid',
  store: north,
  requestedQuantity,
  approvedQuantity: null,
  receivedQuantity: null,
});
const returned = {
  id: 'return-1',
  returnNumber: 'FIXTURE-RETURN-01',
  status: 'SUBMITTED',
  returnDate: '2026-12-10',
  version: 1,
  returnReason: 'End of season',
  lines: [line('line-1', 'FIX-DISPATCH-01', 2), line('line-2', 'FIX-DISPATCH-02', 1)],
};

export const page = (items, nextCursor = null) => ({
  items,
  pageInfo: { hasMore: nextCursor !== null, nextCursor, limit: 10 },
});

export function distributorResponse(path, params) {
  switch (path) {
    case '/retail-store-inventory':
      return page(
        stores
          .filter((store) => !params.get('storeKey') || store.storeKey === params.get('storeKey'))
          .map((store) => ({
            ...store,
            styles: store.styles.filter(
              (card) =>
                !params.get('purchaseMode') || card.purchaseMode === params.get('purchaseMode'),
            ),
          })),
      );
    case '/retail-store-inventory/store-fifo/availability': {
      const stock = tee.cells[params.get('sizeId')]?.saleReturn;
      return {
        storeKey: params.get('storeKey'),
        styleId: params.get('styleId'),
        sizeId: params.get('sizeId'),
        asOfDate: params.get('date'),
        availableForSale: stock?.availableForActualSale ?? 0,
        availableForReturn: stock?.availableForNewReturn ?? 0,
        eligibleSourceCount: 2,
        excluded: { receivedAfterDateUnits: 3, unverifiedReceiptUnits: 0 },
      };
    }
    case '/retail-store-inventory/sources':
    case '/distributor-sales-reports':
      return page([]);
    case '/distributor-returns':
      return page([returned]);
    case '/distributor-returns/return-1':
      return returned;
  }
}
