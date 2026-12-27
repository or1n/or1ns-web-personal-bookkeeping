// The yearly income tax estimate for one person under state-pension age without a fiscal partner. Pure; integer cents. Not tax advice.
import { boxOne, generalCredit, labourCredit } from "./calc.mjs";
import { RULES } from "./rules.mjs";
import { TAX_RULES, TAX_CHECKED } from "./incometax-rules.mjs";
import { fail } from "./model.mjs";

const pct = (cents, percent) => Math.round((cents * percent) / 100);
const MAX = 100_000_000_00;

export const AMOUNTS = ["wageCents", "withheldCents", "prepaidCents", "ownHomeCents", "travelCents", "lijfrenteCents", "giftCents", "periodicGiftCents", "culturalCents", "medicalCents", "medicalRaisedCents", "otherDeductionCents", "bankCents", "investCents", "debtCents"];

/** Typed input from untrusted data. `form` is "row" (other work) or "winst" (business profit). */
export function cleanTax(input) {
  const b = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const out = {};
  for (const k of AMOUNTS) {
    if (b[k] === undefined) continue;
    if (!Number.isInteger(b[k]) || b[k] < 0 || b[k] > MAX) throw fail(`${k}: a whole number of cents`);
    out[k] = b[k];
  }
  if (b.actualReturnCents !== undefined && b.actualReturnCents !== null) {
    if (!Number.isInteger(b.actualReturnCents) || Math.abs(b.actualReturnCents) > MAX) throw fail("actualReturnCents: a whole number of cents");
    out.actualReturnCents = b.actualReturnCents;
  }
  if (b.form !== undefined) { if (!["row", "winst"].includes(b.form)) throw fail("form: row or winst"); out.form = b.form; }
  if (b.child !== undefined) out.child = b.child === true;
  return out;
}

/** Deemed (or lower actual) return and tax of box 3, on the balances of 1 January. */
export function box3(r, { bankCents, investCents, debtCents, actualReturnCents }) {
  const debts = Math.max(0, debtCents - r.debtThreshold);
  const base = bankCents + investCents - debts;
  const taxedBase = Math.max(0, base - r.free);
  const deemed = Math.max(0, pct(bankCents, r.bankPct) + pct(investCents, r.otherPct) - pct(debts, r.debtPct));
  let income = taxedBase > 0 ? Math.round((deemed * taxedBase) / base) : 0;
  const usedActual = actualReturnCents !== undefined && actualReturnCents < income;
  if (usedActual) income = Math.max(0, actualReturnCents);
  return { base, taxedBase, income, tax: pct(income, r.ratePct), usedActual };
}

function giftDeduction(g, income, v) {
  const extra = Math.min(g.culturalExtraMax, pct(Math.min(v.culturalCents, v.giftCents + v.periodicGiftCents), g.culturalExtraPct));
  const threshold = Math.max(g.thresholdMin, pct(income, g.thresholdPct));
  // the cultural extra is counted on ordinary gifts first and raises their maximum
  const ordinaryExtra = v.giftCents > 0 ? extra : 0;
  const ordinary = Math.max(0, Math.min(v.giftCents + ordinaryExtra - threshold, pct(income, g.maxPct) + ordinaryExtra));
  return ordinary + Math.min(g.periodicMax, v.periodicGiftCents + extra - ordinaryExtra);
}

function medicalDeduction(m, income, v) {
  const raised = income <= m.raiseUpTo ? pct(v.medicalRaisedCents, m.raisePct) : 0;
  const threshold = income <= m.low ? m.min : income <= m.high ? pct(income, m.pct) : m.base + pct(income - m.high, m.highPct);
  return Math.max(0, v.medicalCents + v.medicalRaisedCents + raised - threshold);
}

/** Everything for one set of figures: the box 1 and box 3 incomes, deductions, credits and tax. */
function compute(year, v, business) {
  const r = RULES[year], x = TAX_RULES[year];
  // own home is entered as the net deductible amount
  const box1Before = v.wageCents + business.taxable - v.lijfrenteCents - v.travelCents - v.ownHomeCents;
  const b3 = box3(x.box3, v);
  const threshold = Math.max(0, box1Before) + b3.income;
  const gifts = giftDeduction(x.gifts, threshold, v);
  const medical = medicalDeduction(x.medical, threshold, v);
  const personal = gifts + medical + v.otherDeductionCents;
  const from1 = Math.min(personal, Math.max(0, box1Before));
  const box1 = Math.max(0, box1Before - from1);
  const box3Income = Math.max(0, b3.income - (personal - from1));
  const total = box1 + box3Income;

  const top = r.brackets[1].to;
  const limited = from1 + v.ownHomeCents + business.facilities;
  const inTop = Math.max(0, Math.min(limited, box1 + limited - top));
  const box1Tax = boxOne(box1, r.brackets) + pct(inTop, r.brackets[2].pct - x.deductionMaxPct);
  const box3Tax = pct(box3Income, x.box3.ratePct);
  const work = v.wageCents + business.work;
  const credits = {
    general: generalCredit(total, r.ahk),
    labour: labourCredit(work, r.ak),
    combination: v.child && work > x.iack.from ? Math.min(x.iack.max, pct(work - x.iack.from, x.iack.pct)) : 0,
  };
  const tax = Math.max(0, box1Tax + box3Tax - credits.general - credits.labour - credits.combination);
  return { box1, box3: b3, box3Income, total, threshold, gifts, medical, personal, box1Tax, box3Tax, credits, tax };
}

/**
 * @param {{ year: number, books: any, yearInputs: any, saved: any, today: string }} o books: yearOverview() of the year
 */
export function incomeTaxOverview({ year, books, yearInputs, saved, today }) {
  const deadline = `${year + 1}-05-01`;
  if (!TAX_RULES[year] || !books.supported) return { year, supported: false, deadline };
  /** @type {Record<string, any>} */
  const v = { ...Object.fromEntries(AMOUNTS.map((k) => [k, 0])), wageCents: yearInputs.otherIncomeCents, lijfrenteCents: yearInputs.lijfrenteCents, form: "row", child: false, ...cleanTax(saved) };
  const f = books.figures, r = RULES[year];
  const accounting = f.profit + f.investDeduction;
  const winst = v.form === "winst";
  const business = winst
    ? { result: f.profit, taxable: f.taxableProfit, work: f.profit, facilities: Math.max(0, f.zelfstandigen + f.starters + f.mkb) }
    : { result: accounting, taxable: accounting, work: accounting, facilities: 0 };
  const out = compute(year, v, business);
  const zvw = pct(Math.max(0, Math.min(business.taxable, r.zvwMax - v.wageCents)), r.zvwPct);
  const paid = v.withheldCents + v.prepaidCents;
  return {
    year, supported: true, deadline, checked: TAX_CHECKED, inputs: v, sources: TAX_RULES[year].sources,
    provisional: TAX_RULES[year].box3.provisional, running: today <= `${year}-12-31`,
    business: { form: v.form, accounting, result: business.result, taxable: business.taxable },
    ...out, zvw, paid, balance: out.tax - paid,
    documents: ["annualStatement", "bank", "business", ...(v.ownHomeCents ? ["home"] : []), ...(v.lijfrenteCents ? ["annuity"] : []), ...(out.gifts || v.giftCents || v.periodicGiftCents ? ["gifts"] : []), ...(v.medicalCents || v.medicalRaisedCents ? ["medical"] : []), ...(v.travelCents ? ["travel"] : []), ...(v.prepaidCents ? ["provisional"] : [])],
  };
}
