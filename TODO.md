# TODO: Fix Medicine and Purchase Modules

## Phase 1: Backend - Medicine Model
- [ ] 1.1 Remove `quantity`, `batchNumber`, `expiryDate` fields from Medicine.js
- [ ] 1.2 Keep only product definition fields

## Phase 2: Backend - Medicine Controller
- [ ] 2.1 Update addMedicine to NOT accept quantity, expiryDate, batchNumber
- [ ] 2.2 Update searchMedicines to use Inventory for stock lookup
- [ ] 2.3 Update getLowStockMedicines to aggregate from Inventory
- [ ] 2.4 Update getExpiringMedicines to use Inventory
- [ ] 2.5 Update getInventoryReport to aggregate from Inventory
- [ ] 2.6 Update getMedicine to include Inventory stock

## Phase 3: Backend - Purchase Controller
- [ ] 3.1 Update addPurchase to create Inventory entries instead of Medicine entries
- [ ] 3.2 Handle existing batch in Inventory (update quantity) vs new batch (create new)

## Phase 4: Backend - Inventory Model
- [ ] 4.1 Add static method to get medicine with total stock from Inventory

## Phase 5: Frontend - Medicines Page
- [ ] 5.1 Remove quantity, expiryDate, batchNumber from form
- [ ] 5.2 Update table to show stock from Inventory (via API)
- [ ] 5.3 Update stats cards to use Inventory data

## Phase 6: Frontend - Purchases Page
- [ ] 6.1 Minor adjustments if needed for the new flow
