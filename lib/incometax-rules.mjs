// Income tax figures beyond the business rules of rules.mjs (box 1 brackets, credits and Zvw live there). Cents and percent.
// Checked 2026-12-27 on belastingdienst.nl; "provisional" figures are fixed by the Belastingdienst early in the next year.
const c = (euro) => Math.round(euro * 100);
const SITE = "https://www.belastingdienst.nl/wps/wcm/connect";

export const TAX_CHECKED = "2026-12-27";
export const TAX_RULES = {
  2026: {
    box3: { bankPct: 1.28, otherPct: 6.0, debtPct: 2.7, free: c(59357), debtThreshold: c(3800), ratePct: 36, provisional: true },
    deductionMaxPct: 37.56,
    gifts: { thresholdPct: 1, thresholdMin: c(60), maxPct: 10, periodicMax: c(1500000), culturalExtraPct: 25, culturalExtraMax: c(1250) },
    medical: { min: c(166), low: c(9680), pct: 1.65, high: c(51411), base: c(848), highPct: 5.75, raiseUpTo: c(41123), raisePct: 40 },
    iack: { from: c(6239), pct: 11.45, max: c(3032) },
    sources: {
      box1: `${SITE}/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1`,
      credits: `${SITE}/fisin/fisin2026/heffingskortingen`,
      box3: `${SITE}/nl/box-3/content/berekening-box-3-inkomen-2026`,
      gifts: `${SITE}/fisin/fisin2026/aftrek_giften`,
      medical: `${SITE}/fisin/fisin2026/aftrek_specifieke_zorgkosten`,
      limit: `${SITE}/nl/aftrek-en-kortingen/content/afbouw-tarief-aftrekposten-bij-hoog-inkomen`,
    },
  },
};
