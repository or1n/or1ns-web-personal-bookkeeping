# Bookkeeping

**Books and yearly income tax figures for a Dutch one-person business with the KOR, on your own PC**

![Node 26](https://img.shields.io/badge/Node_26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![no build step](https://img.shields.io/badge/no_build_step-555555?style=flat-square) [![Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue?style=flat-square)](LICENSE)

[What it does](#what-it-does) · [Features](#features) · [How it is built](#how-it-is-built) · [Run](#run) · [Security](#security) · [Credits](#credits-and-licence)

<img src="docs/screenshots/bookkeeping.png" width="900" alt="Bookkeeping year overview with the made-up example profile">

## What it does

- Keeps purchases with receipts, assets, kilometres, hours and other income; takes the invoices from the Invoices app.
- Shows who has paid, what is overdue and how close the year is to the KOR limit of EUR 20,000.
- Makes a profit and loss statement and balance overview per year, quarter or month, and a 2026 income tax estimate (box 1, box 3, deductions, credits).
- Lists the figures for the income tax return (2025, 2026, 2027) with how each one is calculated.
- English and Dutch. It files nothing and it is not tax advice.

The built-in example profile `jane-doe` is made up.

## Features

| Feature | What you get |
| --- | --- |
| **Year overview** | Profit, depreciation, investment deduction, entrepreneur deductions, SME exemption, tax and Zvw estimate, balance figures, checks and tips. |
| **Profit and loss** | Income statement and balance overview per period, printed or saved as PDF. |
| **Income tax** | Estimate of what to pay or get back for 2026, side business as other work or as business profit, document checklist, deadline 1 May. Not tax advice. |
| **Invoices and payments** | Open, overdue and paid per customer; payments suggested from the Finance app's bank import, confirmed by you. |
| **Receipts** | PDF or picture attached to a purchase or asset, kept by content hash. |
| **Export** | CSV per list and for the year; print or save as PDF. |
| **Profiles** | Same names as in Invoices and Finance. |

Figures marked on screen as not verified come from secondary sources or from the year before. Other income that matches an invoice is counted once. The tax estimate assumes you are under state-pension age.

## How it is built

<img src="docs/diagrams/how-it-works.svg" width="900" alt="How Bookkeeping works">

| Layer | How |
| --- | --- |
| **Front end** | ES modules drawn with lit-html, strict Content-Security-Policy, shared UI library only |
| **Back end** | Personal suite server on port 8780, plain `node:http`, no packages |
| **Data** | One JSON file per profile plus receipts, integer cents, daily backups; keep the folder 7 years |
| **Quality** | `node --test tests/*.test.mjs` |

## Run

```powershell
node personal/tray/server.mjs
```

Then open `http://localhost:8780/bookkeeping/`.

## Security

Listens on this PC only; writes need the app's own header and a local origin. Files are not encrypted, so they are as safe as your Windows account and disk encryption; the optional server copy (Storage button) copies them too.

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
