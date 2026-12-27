# LedgerX

A local-first personal finance workspace for importing bank CSVs, reviewing
monthly cash flow, managing category budgets and exporting ledger records.

## Features

- Clearly labeled sample and personal workspaces.
- Monthly income, expenses, net cash flow, savings rate and spending breakdown.
- Editable transaction journal with type, category and search filters.
- Statement import with column mapping, signed or debit/credit format,
  date parsing, review preview, suggestions and repeat-import detection.
- Monthly budget limits and overspending indicators.
- CSV export, versioned JSON backup/restore and currency display.

Transaction data stays in browser storage. No bank credentials or cloud account
connection is required. Transfers are intentionally excluded from cash flow.
Currency selection changes presentation only; no automatic currency conversion
or investment/account advice is provided.

## Run locally

    python -m http.server 8080 --directory site

Open http://localhost:8080. The sample workspace is ready to explore; use the
personal workspace for real records.

## Import format

Use a CSV with a header row, date, description and signed amount; alternatively
provide separate debit and credit columns. Select ISO, US, or day-first date
format and sign convention before importing. Invalid rows are listed and
duplicate occurrences from the same statement are skipped. Review the preview.
The downloaded sample CSV provides a starting example.

## Tests

    npm test

For Windows with Microsoft Edge and Playwright installed:

    python browser_smoke.py

## Architecture

The ledger engine uses integer minor units, strict dates, explicit types and
category rules, rolling monthly aggregation, budget comparisons and CSV parser
logic. The static browser app keeps the two workspaces isolated and renders
financial data without sending it to servers. Browser storage can be cleared;
use JSON backups to move or preserve data.

See PLAN.md and CASE_STUDY.md for scope and verification.

## Live application

https://tahagillani-ledgerx.static.hf.space/

![LedgerX sample dashboard](docs/dashboard.png)

Verified public browser import with $1,000 income and $52.25 expenses,
resulting in $947.75 net cash flow. The data persisted after reload, mobile
viewport passed, and no external network requests occurred during the
tested finance workflow.
