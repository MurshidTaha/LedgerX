# LedgerX — Portfolio case study

## Problem

Bank statements can be difficult to reconcile manually, especially when
categorizing transactions, comparing months, and checking whether spending
matches a budget. LedgerX turns statement CSVs into a searchable ledger and
a monthly money review.

## Solution

Users start with a clearly labeled sample workspace or an empty personal
workspace. They can import statements, map and preview columns, skip existing
transactions, repair invalid rows, manually edit and categorize entries,
review cash flow and budgets, then export or back up their own data.

![LedgerX monthly overview with labeled sample data](docs/dashboard.png)

## Engineering decisions

- Money is represented as integer minor units to avoid binary floating-point
  rounding errors. Types distinguish income, expenses and transfers.
- The CSV parser handles quoted fields, validates row structure and supports
  signed amounts or debit/credit columns and explicit date formats.
- Repeat imports use transaction fingerprints and occurrence counts so
  legitimate identical rows can coexist without duplicating a statement.
- Monthly aggregation computes income, expenses, net cash flow, category
  spending and budget balance. Transfers do not alter spending or income.
- A responsive static frontend offers local browser persistence and portable
  transaction exports and versioned JSON backups. No financial API is required.

## Verification

Eight automated tests cover monetary precision, dates, CSV parsing,
deduplication, debit/credit validation, transfer exclusion, budget math,
backup validation, malformed amounts and round-trip exports. Actual browser
tests cover importing a synthetic statement, duplicate detection, editing,
creating a budget, adding transfers, CSV download, deleting and restoring
a record from backup, workspace isolation, reload persistence, and mobile
layout.

## Scope and trade-offs

The app works on one browser/device and one displayed currency per workspace.
It requires the user to review statement mappings. Live bank synchronization,
shared budgeting, encrypted cloud storage and multi-currency conversion are
future extensions. A public static demo can be used without sending
transaction data to a backend.

## Public release

- Live application: https://tahagillani-ledgerx.static.hf.space/
- Source: https://github.com/MurshidTaha/LedgerX
- Public browser check imported a synthetic statement ($1,000 income and
  $52.25 expenses), verified $947.75 net cash flow, persistence and mobile
  layout, with no cross-origin requests detected.
- GitHub Actions run 52053474752 passed all eight tests.
- Hosted using a free Hugging Face Static Space. Cost zero.
