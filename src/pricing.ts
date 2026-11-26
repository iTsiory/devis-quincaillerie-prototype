// Règles commerciales (onglet « Règles commerciales »). Hypothèses : voir README.
//  - marge calculée sur le PRIX DE VENTE (PV = PA / (1 - marge)), comme les 60 lignes de l'historique ;
//  - remise volume appliquée à la ligne ; urgence +5 pts (milieu de la fourchette 3 à 8).
export const RULES = {
  margeCiblePts: 30,
  remise20Pts: 3,
  remise50Pts: 5,
  urgencePts: 5,
  planchePts: 10,
  marcMargePts: 15,
  marcTotalHt: 5000,
  validiteJours: 30,
  validiteCollectiviteJours: 60,
};

export interface Price {
  pa: number;
  margePts: number;
  marge: number;
  pvUnit: number;
  total: number;
  notes: string[];
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export function price(pa: number, nbCond: number, urgent: boolean): Price {
  let pts = RULES.margeCiblePts;
  const notes = [`marge cible ${pts} %`];
  if (nbCond >= 50) {
    pts -= RULES.remise50Pts;
    notes.push(`remise volume −${RULES.remise50Pts} pts (≥ 50 cond.)`);
  } else if (nbCond >= 20) {
    pts -= RULES.remise20Pts;
    notes.push(`remise volume −${RULES.remise20Pts} pts (≥ 20 cond.)`);
  }
  if (urgent) {
    pts += RULES.urgencePts;
    notes.push(`urgence +${RULES.urgencePts} pts`);
  }
  const marge = pts / 100;
  const pvUnit = round2(pa / (1 - marge));
  return { pa, margePts: pts, marge, pvUnit, total: round2(pvUnit * nbCond), notes };
}

export interface MarcVerdict {
  needed: boolean;
  reasons: string[];
}

export function needsMarc(prices: Price[], totalHt: number): MarcVerdict {
  const reasons: string[] = [];
  if (totalHt > RULES.marcTotalHt) reasons.push(`total ${totalHt.toFixed(2)} € HT > ${RULES.marcTotalHt} €`);
  const low = prices.filter((p) => p.margePts < RULES.marcMargePts);
  if (low.length) reasons.push(`marge < ${RULES.marcMargePts} % sur ${low.length} ligne(s)`);
  if (prices.some((p) => p.margePts < RULES.planchePts)) reasons.push(`marge sous le plancher de ${RULES.planchePts} %`);
  return { needed: reasons.length > 0, reasons };
}
