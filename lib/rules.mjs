// Dutch income tax figures per tax year, as data. Amounts in integer cents, rates in percent.
// status: "official" read on belastingdienst.nl / ondernemersplein, "secondary" from trade press or banks,
// "carried" the figure of an earlier year because no new one was found. Checked 2026-12-25; not tax advice.
const c = (euro) => Math.round(euro * 100);

// arbeidskorting: rows of { to, base, pct, from }: base + pct% of (income - from), for income up to `to`
const ak = (...rows) => rows.map(([to, base, pct, from]) => ({ to: to === null ? Infinity : c(to), base: c(base), pct, from: c(from) }));

const Y2025 = {
  year: 2025,
  zelfstandigenaftrek: c(2470), startersaftrek: c(2123), mkbPct: 12.7, hours: 1225,
  brackets: [{ to: c(38441), pct: 35.82 }, { to: c(76817), pct: 37.48 }, { to: Infinity, pct: 49.5 }],
  ahk: { max: c(3068), from: c(28406), pct: 6.337 },
  ak: ak([12169, 0, 8.053, 0], [26288, 980, 30.03, 12169], [43071, 5220, 2.258, 26288], [129078, 5599, -6.51, 43071], [null, 0, 0, 0]),
  zvwPct: 5.26, zvwMax: c(75864),
  kmCents: 23,
  kia: { min: c(2900), pctTo: c(70602), pct: 28, flat: c(19769), flatTo: c(130744), end: c(392230), phasePct: 7.56 },
  status: { zelfstandigenaftrek: "official", startersaftrek: "secondary", mkbPct: "secondary", brackets: "official", zvw: "official", km: "official", kia: "official" },
};

const Y2026 = {
  year: 2026,
  zelfstandigenaftrek: c(1200), startersaftrek: c(2123), mkbPct: 12.7, hours: 1225,
  brackets: [{ to: c(38883), pct: 35.75 }, { to: c(78426), pct: 37.56 }, { to: Infinity, pct: 49.5 }],
  ahk: { max: c(3115), from: c(29736), pct: 6.398 },
  ak: ak([11965, 0, 8.324, 0], [25845, 996, 31.009, 11965], [45592, 5300, 1.95, 25845], [132920, 5685, -6.51, 45592], [null, 0, 0, 0]),
  zvwPct: 4.85, zvwMax: c(79409),
  kmCents: 25,
  kia: { min: c(2900), pctTo: c(71683), pct: 28, flat: c(20072), flatTo: c(132746), end: c(398236), phasePct: 7.56 },
  status: { zelfstandigenaftrek: "official", startersaftrek: "official", mkbPct: "secondary", brackets: "official", zvw: "official", km: "official", kia: "official" },
};

const Y2027 = {
  year: 2027,
  zelfstandigenaftrek: c(900), startersaftrek: c(10), mkbPct: 12.7, hours: 1225,
  brackets: [{ to: c(39337), pct: 35.84 }, { to: c(80819), pct: 38.02 }, { to: Infinity, pct: 49.5 }],
  ahk: { max: c(3164), from: c(30910), pct: 6.34 },
  ak: ak([12438, 0, 8.273, 0], [26865, 1029, 30.297, 12438], [47784, 5400, 1.869, 26865], [136740, 5791, -6.51, 47784], [null, 0, 0, 0]),
  zvwPct: 5.02, zvwMax: c(82543),
  kmCents: 25,
  kia: Y2026.kia,
  status: { zelfstandigenaftrek: "official", startersaftrek: "secondary", mkbPct: "secondary", brackets: "official", zvw: "secondary", km: "secondary", kia: "carried" },
};

export const RULES = { 2025: Y2025, 2026: Y2026, 2027: Y2027 };
export const YEARS = Object.keys(RULES).map(Number);

export const KOR_LIMIT = c(20000);
export const KOR_WARN_PCT = 80;
/** Below this a purchase is a cost in one go; from it, a business asset that is written off. */
export const ASSET_MIN = c(450);
/** At most 20% a year, so never fewer than five years. */
export const MIN_YEARS = 5;
export const RETENTION_YEARS = 7;
