# Distributor mobile API contracts

The mobile workspace reuses the existing authenticated API mounts and server role rules.

| Method and path | Contract used |
| --- | --- |
| GET /retail-store-inventory | Store cursor, exact storeKey, optional Style search and purchase mode. Complete native size matrices for each returned Store. Mapped Store keys begin with S:. Historical destination keys begin with D:. |
| GET /retail-store-inventory/sources | Exact Store, Style and purchase mode, optional size and source cursor. Authorized source receipt, ledger and Dispatch identity. |
| GET /retail-store-inventory/store-fifo/availability | Exact Store, Style, size and India business date. The quantities for sale and new return are independently authoritative for that date. |
| POST /retail-store-inventory/store-fifo/sales-reports | One size and positive whole quantity, reportDate and optional remarks, with Idempotency-Key. Returns the persisted sales report and replay indicator. |
| POST /retail-store-inventory/store-fifo/returns | One size and positive whole quantity, returnDate, mandatory returnReason and optional remarks, with Idempotency-Key. Returns the persisted return and replay indicator. |
| GET /distributor-sales-reports and /:id | Role-scoped cursor history and detail. The persisted report ID serves as its reference. |
| GET /distributor-returns and /:id | Role-scoped cursor history and detail. Optional lifecycle status applies before pagination. |
| POST /distributor-returns/:id/cancel | Existing cancellation with expectedVersion. The Distributor must own the return and its status must permit the action. |

The Store FIFO engine selects verified receipt-backed Sale-or-Return positions as of the transaction date. It locks the Store cell and each eligible source position, recomputes available quantity and posts deterministically in receipt order. Approved unreceived returns reserve stock against sales and new returns. Pending return requests reserve stock against additional return requests. An exact retry can return a previously committed document. A conflicting payload under the same key is rejected. The mobile client uses only the returned allocation.

The additive history enhancement exposes optional line-level Store identity using the existing Sale Order destination's stored label and code and its mapped Store or historical destination key. A transaction can span multiple destinations, so the Store is carried on each line. This adds no addresses, contacts, Store master access, schema changes, authorization changes or per-row client requests. Old APIs remain usable and show Store identity as unavailable. The mobile client has no required new capability check because it does not depend on the added field to authorize, filter or submit a transaction.

Roll out the API to every instance before distributing the enhanced mobile bundle. Verify consistent Store projections across the target pool and avoid mixed API instances. Roll back the mobile bundle before rolling back the API. Local verification does not exercise target load balancing, release, or rollback.
