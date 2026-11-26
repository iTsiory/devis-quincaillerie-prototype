// Sortie finale : brouillon de devis OU question à poser OU note de routage. Texte en français, rien d'inventé.
import type { Analysis, LineOut } from './pipeline.ts';

const eur = (x: number) => x.toFixed(2).replace('.', ',') + ' €';

function qtyText(l: LineOut): string {
  if (l.nbCond === null) return 'quantité à préciser';
  return l.spec.unit === 'boite' || (l.chosen && l.chosen.cond > 1) ? `${l.nbCond} cond. de ${l.chosen!.cond}` : `${l.nbCond} pièce(s)`;
}

export function composeDevis(a: Analysis): string {
  const rows = a.lines.map((l) => {
    const p = l.price!;
    return `  - ${l.libelle} [${l.chosen!.ref}] : ${qtyText(l)} × ${eur(p.pvUnit)} HT = ${eur(p.total)} (délai ${l.chosen!.delai} j${l.chosen!.stock ? ', en stock' : ', hors stock'})`;
  });
  return [
    `BROUILLON DE DEVIS — ${a.client?.nom ?? '(client ?)'}`,
    ...rows,
    `  Total HT : ${eur(a.totalHt ?? 0)} — validité ${a.validiteJours} jours`,
    a.marc ? `  ⚠ À faire valider par Marc avant envoi : ${a.marcReasons.join(' ; ')}` : '  Pas de validation Marc requise.',
  ].join('\n');
}

export function composeQuestion(a: Analysis): string {
  const qs = a.findings.filter((f) => ['QUANTITE', 'MATIERE', 'DIMENSION', 'TYPE'].includes(f.label));
  const lines = qs.map((f) => `  - (${f.label}) ${f.detail}`);
  return ['QUESTION À POSER AU CLIENT', ...lines].join('\n');
}

export function composeRoutage(a: Analysis): string {
  const who = a.client ? `${a.client.commercial} (commercial attitré)` : 'le commercial du canal de réception';
  const lines = a.findings.map((f) => `  - (${f.label}) ${f.detail}`);
  return [`ROUTAGE HUMAIN → ${who}`, ...lines].join('\n');
}

export function compose(a: Analysis): string {
  return a.decision === 'DEVIS' ? composeDevis(a) : a.decision === 'QUESTION' ? composeQuestion(a) : composeRoutage(a);
}
