# Bookkeeping

**Business books for a Dutch one-person business with the KOR, and your own yearly income tax, on your own PC**

![Node 26](https://img.shields.io/badge/Node_26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![no build step](https://img.shields.io/badge/no_build_step-555555?style=flat-square) [![Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue?style=flat-square)](LICENSE)

[What it does](#what-it-does) · [Features](#features) · [How it is built](#how-it-is-built) · [Run](#run) · [Security](#security) · [Credits](#credits-and-licence)

<img src="docs/screenshots/bookkeeping.png" width="900" alt="Business books with the made-up example profile">

## What it does

One app, two places. In the [MONO Backoffice](https://github.com/or1n/or1ns-web-mono-backoffice) suite it is the business books. In the Personal suite it is **Year overview**: your income tax for one year, with the business figures read from MONO.

- Keeps purchases with receipts, assets, kilometres, hours and other income; takes the invoices from the Invoices app.
- Shows who has paid, what is overdue and how close the year is to the KOR limit of EUR 20,000.
- Makes a profit and loss statement and balance overview per year, quarter or month, and a 2026 income tax estimate (box 1, box 3, deductions, credits).
- Lists the figures for the income tax return (2025, 2026, 2027) with how each one is calculated.
- English and Dutch. It files nothing and it is not tax advice.

The built-in example profile `jane-doe` is made up.

## Features

| Feature | What you get |
| --- | --- |
| **Business year** | Profit, depreciation, investment deduction, entrepreneur deductions, SME exemption, tax and Zvw estimate, balance figures, checks and tips. |
| **Profit and loss** | Income statement and balance overview per period, printed or saved as PDF. |
| **Income tax** | Estimate of what to pay or get back for 2026, side business as other work or as business profit, document checklist, deadline 1 May. Not tax advice. |
| **Invoices and payments** | Open, overdue and paid per customer; payments suggested from the Finance app's bank import, confirmed by you. |
| **Receipts** | PDF or picture attached to a purchase or asset, kept by content hash. |
| **Export** | CSV per list and for the year; print or save as PDF. |
| **Year overview** | Personal suite only: the income tax estimate, with wage and tax withheld filled from your payslips. |
| **One-way feed** | The business books answer a read-only request for one year's figures, with a token. Nothing goes back; the last answer is kept for when the books are off. |
| **Profiles** | Same names as in Invoices and Finance. |

Figures marked on screen as not verified come from secondary sources or from the year before. Other income that matches an invoice is counted once. In the business suite the estimate counts the business profit alone. The tax estimate assumes you are under state-pension age.

## How it is built

<img src="docs/diagrams/how-it-works.svg" width="900" alt="How Bookkeeping works">

| Layer | How |
| --- | --- |
| **Front end** | ES modules drawn with lit-html, strict Content-Security-Policy, shared UI library only |
| **Back end** | Local Personal or MONO Backoffice suite server, plain `node:http`, no packages |
| **Data** | One JSON file per profile plus receipts, integer cents, daily backups; keep the folder 7 years |
| **Quality** | `node --test tests/*.test.mjs` |

## Run

```powershell
node personal/tray/server.mjs
```

Then open `http://localhost:<port>/bookkeeping/`. That is the year overview. For the business books run `node mono-backoffice/tray/server.mjs` and open the same path on its port. To link them, show the token in the business books and paste it, with their address, into the year overview.

<img src="docs/screenshots/year-overview.png" width="900" alt="Year overview with the made-up example profile">

## Security

Listens on this PC only; writes need the app's own header and a local origin. The year feed also needs its token, which gives read access to figures only; the address it is read from must be https or this PC. Files are not encrypted, so they are as safe as your Windows account and disk encryption; the optional server copy (Storage button) copies them too.

Report a problem privately through the repository's GitHub security advisories.

## Related

**Personal suite:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Invoices](https://github.com/or1n/or1ns-web-personal-invoices) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter)

[All repositories](https://github.com/or1n/or1ns-web-apps) · [Shared UI library](https://github.com/or1n/or1ns-web-shared)

## Credits and licence

Code and design by or1n, under the [Apache License 2.0](LICENSE) ([NOTICE](NOTICE)). Third-party material is listed in [CREDITS.md](CREDITS.md).

<!-- shared:begin -->
> [!NOTE]
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself.
<!-- shared:end -->
