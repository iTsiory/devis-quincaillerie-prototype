// `npm run eval` : compare la sortie du prototype à data/attendu.json (vérité terrain écrite à la main, commitée AVANT le matcher).
// Tout est imprimé, échecs compris. Ce fichier ne modifie jamais attendu.json.
import { readFileSync } from 'node:fs';
import { loadDemandes, loadEnv } from './data.ts';
import { analyse } from './pipeline.ts';
import type { Analysis, LineOut } from './pipeline.ts';

interface AttLine {
  libelle: string; groupe?: string[]; candidats?: string[]; choisi?: string; qte_cond?: number | null; marge?: number; pu_pv?: number;
}
interface Att {
  id: string; decision: string; valide_marc: boolean | null; manquants: string[]; validite_jours: number; total_ht: number | null; lignes: AttLine[];
}

const att: Att[] = JSON.parse(readFileSync(new URL('../data/attendu.json', import.meta.url), 'utf8')).demandes;
const env = loadEnv();
const demandes = loadDemandes();

const refsOf = (l: AttLine) => new Set(l.groupe ?? l.candidats ?? []);
const gotRefs = (l: LineOut) => new Set(l.group.length ? l.group : l.ambiguous);
const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
const jac = (a: Set<string>, b: Set<string>) => {
  const i = [...a].filter((x) => b.has(x)).length;
  return i / (a.size + b.size - i || 1);
};
const eq = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

/** Apparie chaque ligne attendue à la ligne obtenue qui partage le plus de références ; les lignes sans référence s'apparient dans l'ordre. */
function pair(exp: AttLine[], got: LineOut[]): { e: AttLine; g: LineOut | null }[] {
  const used = new Set<LineOut>();
  return exp.map((e) => {
    const er = refsOf(e);
    let best: LineOut | null = null;
    let bestScore = 0;
    for (const g of got) {
      if (used.has(g)) continue;
      const gr = gotRefs(g);
      const s = er.size === 0 ? (gr.size === 0 ? 1 : 0) : jac(er, gr);
      if (s > bestScore) { best = g; bestScore = s; }
    }
    if (best) used.add(best);
    return { e, g: best };
  });
}

interface Tally { ok: number; n: number }
const T: Record<string, Tally> = {};
const tally = (k: string, ok: boolean) => {
  (T[k] ??= { ok: 0, n: 0 }).n++;
  if (ok) T[k].ok++;
};
let tp = 0, fp = 0, fn = 0;
const tick = (b: boolean) => (b ? 'OK  ' : 'FAUX');

console.log('Éval du prototype contre data/attendu.json (10 demandes)\n');
const failures: string[] = [];
const rows: string[][] = [['Demande', 'Décision att.', 'Décision obt.', 'Manquants att.', 'Manquants obt.', 'Marc a/o', 'Total a/o', 'Lignes ok', 'Tout juste']];
for (const e of att) {
  const d = demandes.find((x) => x.id === e.id)!;
  const a: Analysis = analyse(d, env);
  const gotLabels = a.labels.filter((l) => l !== 'MARQUE');
  const pairs = pair(e.lignes, a.lines);

  const checks: Record<string, boolean> = {};
  checks.decision = a.decision === e.decision;
  const exact = e.manquants.length === gotLabels.length && e.manquants.every((m) => gotLabels.includes(m as never));
  checks.manquants = exact;
  checks.marc = eq(a.marc, e.valide_marc);
  checks.total = eq(a.totalHt, e.total_ht);
  checks.validite = a.validiteJours === e.validite_jours;
  checks.nblignes = a.lines.length === e.lignes.length;
  for (const m of gotLabels) (e.manquants.includes(m) ? tp++ : fp++);
  for (const m of e.manquants) if (!gotLabels.includes(m as never)) fn++;

  let linesOk = 0;
  for (const { e: el, g } of pairs) {
    const refsOk = !!g && (refsOf(el).size === 0 ? gotRefs(g).size === 0 : same(refsOf(el), gotRefs(g)));
    const chosenExp = el.choisi && el.choisi !== 'NULL' ? el.choisi : null;
    const chosenOk = !!g && (g.chosen?.ref ?? null) === chosenExp;
    const qtyOk = !!g && eq(g.nbCond, el.qte_cond);
    tally('lignes : références (groupe / candidats)', refsOk);
    tally('lignes : référence choisie', chosenOk);
    tally('lignes : quantité en conditionnements', qtyOk);
    let priceOk = true;
    if (el.pu_pv !== undefined) {
      priceOk = !!g?.price && Math.abs(g.price.pvUnit - el.pu_pv) < 0.005 && Math.abs(g.price.marge - (el.marge ?? NaN)) < 1e-9;
      tally('lignes : marge et prix de vente unitaire', priceOk);
    }
    const lineOk = refsOk && chosenOk && qtyOk && priceOk;
    if (lineOk) linesOk++;
    else failures.push(`${e.id} ligne « ${el.libelle} » : attendu groupe/cand ${[...refsOf(el)].join(',') || '∅'} choisi ${el.choisi ?? '∅'} qté ${el.qte_cond ?? '∅'}${el.pu_pv !== undefined ? ` pu ${el.pu_pv}` : ''} | obtenu ${g ? ([...gotRefs(g)].join(',') || '∅') : `aucune ligne appariée (lignes obtenues : ${a.lines.map((x) => `${x.group.length || x.ambiguous.length} réf.`).join(' ; ') || 'aucune'})`} choisi ${g?.chosen?.ref ?? '∅'} qté ${g?.nbCond ?? '∅'}${g?.price ? ` pu ${g.price.pvUnit}` : ''}`);
  }
  tally('demandes : décision', checks.decision);
  tally('demandes : manquants exacts', checks.manquants);
  tally('demandes : drapeau validation Marc', checks.marc);
  tally('demandes : total HT', checks.total);
  tally('demandes : validité', checks.validite);
  tally('demandes : même nombre de lignes', checks.nblignes);
  const all = Object.values(checks).every(Boolean) && linesOk === e.lignes.length;
  tally('demandes : TOUT juste (décision, manquants, Marc, total, validité, lignes)', all);
  for (const [k, ok] of Object.entries(checks)) if (!ok) {
    const att = { decision: e.decision, manquants: e.manquants.join('+') || '∅', marc: e.valide_marc, total: e.total_ht, validite: e.validite_jours, nblignes: e.lignes.length }[k];
    const got = { decision: a.decision, manquants: gotLabels.join('+') || '∅', marc: a.marc, total: a.totalHt, validite: a.validiteJours, nblignes: a.lines.length }[k];
    failures.push(`${e.id} ${k} : attendu ${att} | obtenu ${got}`);
  }
  rows.push([e.id, e.decision, a.decision, e.manquants.join('+') || '∅', gotLabels.join('+') || '∅', `${e.valide_marc ?? '∅'}/${a.marc ?? '∅'}`, `${e.total_ht ?? '∅'}/${a.totalHt ?? '∅'}`, `${linesOk}/${e.lignes.length}`, tick(all)]);
}

const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
for (const [i, r] of rows.entries()) {
  console.log(r.map((c, j) => c.padEnd(w[j])).join(' | '));
  if (i === 0) console.log(w.map((x) => '-'.repeat(x)).join('-+-'));
}
console.log('\nTaux globaux');
for (const [k, v] of Object.entries(T)) console.log(`  ${k.padEnd(78)} ${String(v.ok).padStart(2)}/${String(v.n).padEnd(2)} = ${((100 * v.ok) / v.n).toFixed(0)} %`);
const prec = tp / (tp + fp || 1), rec = tp / (tp + fn || 1);
console.log(`  étiquettes « manquants » : précision ${(100 * prec).toFixed(0)} % (${tp}/${tp + fp}), rappel ${(100 * rec).toFixed(0)} % (${tp}/${tp + fn})`);
console.log(`\nÉchecs (${failures.length})`);
for (const f of failures) console.log('  ✗ ' + f);
console.log('\nRappel : 10 demandes seulement, règles écrites en lisant ces mêmes 10 demandes — ces taux mesurent la fidélité aux cas vus, pas la performance sur des demandes nouvelles.');
