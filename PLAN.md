# LedgerX — Project 4 of 10

## Product

A local-first personal ledger for people who want to turn bank statements and
manual entries into a readable monthly spending review. The practical workflow
is import, verify and categorize, review cash flow, establish monthly budgets,
and export or back up the user's own records.

## Locked MVP

- Separate sample and personal workspaces with explicit labeling.
- Manual transaction create/edit/delete; incomes, expenses and transfers.
- CSV preview, mapping of date/description/signed amount or debit/credit,
  category suggestions and repeat-import deduplication.
- Monthly overview, cash flow, spending categories, recent transactions.
- Per-month category budgets, actual spend and remaining budget.
- Search/filter transaction journal, CSV export and JSON backup/restore.
- Responsive dashboard, keyboard-accessible controls and honest empty states.
- Currency display chosen per workspace, no exchange-rate conversion.
- Integer minor units for money; transfers excluded from income/spend.
- Local browser persistence, no financial account connection or paid API.
- Automated tests, real browser tests, free public static deployment and case study.

## Architecture

HTML/CSS/JavaScript frontend and reusable deterministic ledger module. Browser
localStorage stores two isolated workspaces. CSV import processes files on
device. GitHub public repository and standard Actions CI; Hugging Face Static
Space hosts static assets. No external analytics or hosted financial data.

## Boundaries

LedgerX is a personal budgeting and reporting ledger. A CSV import supports
explicit supported date/amount formats and rejects malformed rows; users must
review the preview. Values are single-currency and display formatting does
not convert amounts. No bank credentials, account syncing or financial advice.
Local storage can be cleared by the browser; backup/restore is supported.

## Completion

Real statement-style CSV import and duplicate prevention, accurate calculations,
budget progress, editable entries, data export/backup, public browser tests,
zero-cost deployment and documented portfolio case study.

## Release verification

Public: https://tahagillani-ledgerx.static.hf.space/
Repository: https://github.com/MurshidTaha/LedgerX
Eight unit tests and full desktop browser checks passed, including statement
preview/deduplication, edit/delete, budgets, transfers, backup restore, export,
workspace isolation and persistence. Public browser test verified exact
synthetic cash-flow totals, local persistence, mobile layout and no external
requests. Zero-cost static hosting. Screenshot and case study complete.
