// `npm start` : traite les 10 demandes (ou `npm start -- DEM-03`), sans réseau ni clé.
import { compose } from './compose.ts';
import { loadDemandes, loadEnv } from './data.ts';
import { analyse } from './pipeline.ts';
import type { Analysis } from './pipeline.ts';

const eur = (x: number | undefined) => (x === undefined ? '-' : x.toFixed(2));

export function render(a: Analysis): string {
  const d = a.demande;
  const out: string[] = [];
  out.push(`${'='.repeat(78)}\n${d.id} — ${d.canal} — ${d.expediteur}`);
  out.push(`« ${d.message} »`);
  out.push(`Client : ${a.client ? `${a.client.nom} (${a.client.id}, ${a.client.segment}, ${a.client.commercial})` : 'INCONNU'}`);
  for (const [i, l] of a.lines.entries()) {
    const s = l.spec;
    out.push(`\n  Ligne ${i + 1} — ${l.libelle || s.kind}`);
    out.push(`    extrait : ${s.kind}${s.d !== undefined ? ` Ø${s.d}` : ''}${s.l !== undefined ? ` L${s.l}` : ''}${s.matiere ? ` ${s.matiere}` : ''}${s.zingue ? ' zingué' : ''}, qté ${s.qty ?? '?'}${s.unit ? ' ' + s.unit : ''}`);
    if (l.group.length) out.push(`    équivalents : ${l.group.join(' = ')}`);
    else if (l.ambiguous.length) out.push(`    candidats (produit non tranché) : ${l.ambiguous.join(', ')}`);
    for (const c of l.candidates.slice(0, 3)) out.push(`    · ${c.row.ref} ${c.row.fournisseur} score ${c.score} — ${c.reasons.slice(0, 3).join(' ; ')}`);
    if (l.chosen) out.push(`    choisi : ${l.supplierReason}`);
    if (l.nbCond !== null) out.push(`    ${l.nbCond} cond.${l.price ? ` · marge ${l.price.margePts} % · PV ${eur(l.price.pvUnit)} € · ligne ${eur(l.price.total)} €` : ''}`);
    for (const f of l.findings) out.push(`    ✗ ${f.label} : ${f.detail}`);
    for (const n of l.notes) out.push(`    ℹ ${n}`);
  }
  const demandFindings = a.findings.filter((f) => !a.lines.some((l) => l.findings.includes(f)));
  for (const f of demandFindings) out.push(`  ✗ ${f.label} : ${f.detail}`);
  out.push(`\n  DÉCISION : ${a.decision} — ${a.decisionReason}`);
  out.push(`  Validation Marc : ${a.marc === null ? 'non déterminable' : a.marc ? `OUI (${a.marcReasons.join(' ; ')})` : 'non'}  |  validité ${a.validiteJours} j  |  total HT ${a.totalHt === null ? '-' : eur(a.totalHt)}`);
  out.push('\n' + compose(a).split('\n').map((x) => '  ' + x).join('\n'));
  return out.join('\n');
}

const env = loadEnv();
const only = process.argv.slice(2).filter((x) => !x.startsWith('-'));
const json = process.argv.includes('--json');
const results = loadDemandes().filter((d) => !only.length || only.includes(d.id)).map((d) => analyse(d, env));
if (json) {
  console.log(JSON.stringify(results.map((a) => ({ id: a.demande.id, decision: a.decision, labels: a.labels, marc: a.marc, totalHt: a.totalHt, lignes: a.lines.map((l) => ({ libelle: l.libelle, choisi: l.chosen?.ref ?? null, nbCond: l.nbCond })) })), null, 2));
} else {
  for (const a of results) console.log(render(a) + '\n');
}
