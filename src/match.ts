// Correspondance ligne demandée -> références du catalogue SAP.
// Filtres durs sur les attributs structurés (norme, Ø, longueur, matière, finition) ; pour les familles sans
// attribut (cylindres, cadenas, colliers, mastics, disques) on compare les mots du libellé.
// Les références qui ne diffèrent que par le fournisseur sont regroupées (clé canonique) : un groupe = un produit.
import { canonicalKey, UNSTRUCTURED_SF } from './data.ts';
import type { Catalogue } from './data.ts';
import { UNSTRUCTURED_KINDS } from './extract.ts';
import { fold, tokens } from './text.ts';
import type { CatRow, Flags, Kind, Label, Spec } from './types.ts';

export interface Candidate {
  row: CatRow;
  score: number;
  reasons: string[];
}

export interface Finding {
  label: Label;
  detail: string;
}

export interface Match {
  spec: Spec;
  candidates: Candidate[];
  /** Références équivalentes entre fournisseurs. Un seul groupe = pas d'ambiguïté. */
  groups: Candidate[][];
  findings: Finding[];
  notes: string[];
}

export interface MatchCtx {
  cat: Catalogue;
  flags: Flags;
  /** Références déjà achetées par le client, la plus récente d'abord (pour « comme la dernière fois »). */
  pastRows: (accept: (r: CatRow) => boolean) => CatRow[];
}

const isBeton = (r: CatRow) => /sds|beton/.test(fold(r.libelle));

/** La ligne demandée est-elle de la famille de cette référence ? (par sous-famille et norme du catalogue) */
export function inFamily(kind: Kind, r: CatRow, spec?: Pick<Spec, 'nylstop' | 'clause'>): boolean {
  const sf = fold(r.sf);
  switch (kind) {
    case 'chc': return sf === 'vis metaux' && r.norme === 'DIN 912';
    case 'fhc': return sf === 'vis metaux' && r.norme === 'DIN 7991';
    case 'hexa': return sf === 'vis metaux' && r.norme === 'DIN 933';
    case 'vis_bois': return sf === 'vis bois';
    case 'autoforeuse': return sf === 'vis bardage autoforeuses';
    case 'ecrou': return sf === 'ecrous' && r.norme === (spec?.nylstop ? 'DIN 985' : 'DIN 934');
    case 'rondelle': return sf === 'rondelles';
    case 'tige': return sf === 'tiges filetees';
    case 'resine': return sf === 'scellement chimique';
    case 'mastic': return sf === 'mastics';
    case 'cylindre': case 'cadenas': case 'collier': return sf === 'divers';
    case 'disque': return sf === 'disques';
    case 'cheville': return sf === 'chevilles nylon';
    case 'foret': {
      const c = spec?.clause ?? '';
      const wantBeton = /\bbeton\b|\bsds\b/.test(c);
      const wantMetal = /\bmetal\b|\bhss\b/.test(c);
      const rowBeton = isBeton(r);
      if (!(sf === 'forets metal' || sf === 'forets beton')) return false;
      if (wantBeton && !wantMetal) return rowBeton;
      if (wantMetal && !wantBeton) return !rowBeton;
      return true;
    }
    default: return false;
  }
}

function matiereOk(spec: Spec, r: CatRow): boolean {
  const m = fold(r.matiere);
  switch (spec.matiere) {
    case undefined: return true;
    case 'inox': return m.startsWith('inox');
    case 'acier88': return m.startsWith('acier');
    case 'acier': return m.startsWith('acier');
    case 'vinylester': return m === 'vinylester';
    case 'polyester': return m === 'polyester';
  }
}

function describe(spec: Spec): string {
  const parts = [spec.kind, spec.d !== undefined ? `Ø${spec.d}` : '', spec.l !== undefined ? `L${spec.l}` : '', spec.matiere ?? ''];
  return parts.filter(Boolean).join(' ');
}

export function matchSpec(spec0: Spec, ctx: MatchCtx): Match {
  const spec: Spec = { ...spec0, notes: [...spec0.notes] };
  const findings: Finding[] = [];
  const notes = spec.notes;
  const { cat, flags } = ctx;
  const out = (candidates: Candidate[], groups: Candidate[][]): Match => ({ spec, candidates, groups, findings, notes });

  // --- cas sans catalogue : on le dit, on n'invente pas de référence
  if (spec.kind === 'vis_placo') {
    findings.push({ label: 'HORS_CATALOGUE', detail: 'aucune vis pour plaque de plâtre / rail au catalogue (aucun libellé placo, plâtre, rail, BA13)' });
    return out([], []);
  }
  if (spec.kind === 'vis') {
    findings.push({ label: 'TYPE', detail: 'type de vis non précisé (bois, métaux, autoforeuse…)' });
    return out([], []);
  }
  if (spec.kind === 'cheville' && spec.placo) {
    findings.push({ label: 'HORS_CATALOGUE', detail: 'chevilles pour plaque de plâtre : le catalogue n’a que des chevilles nylon universelles' });
    findings.push({ label: 'TYPE', detail: 'type et dimension de cheville non précisés' });
    return out([], []);
  }

  // --- « comme la dernière fois » : on reprend la référence du dernier devis du client, jamais une supposition
  if (spec.sameAsLast && spec.d === undefined && spec.l === undefined) {
    const past = ctx.pastRows((r) => inFamily(spec.kind, r, spec));
    if (past.length) {
      spec.d = past[0].d ?? undefined;
      spec.l = past[0].l ?? undefined;
      notes.push(`« comme la dernière fois » : dimensions reprises du dernier devis du client (${past[0].ref}, ${past[0].libelle})`);
    } else {
      findings.push({ label: 'TYPE', detail: '« comme la dernière fois » : aucun devis précédent de ce client dans cette famille' });
    }
  }

  let rows = cat.rows.filter((r) => inFamily(spec.kind, r, spec));
  const checks: string[] = [`famille ${spec.kind}`];

  if (UNSTRUCTURED_KINDS.has(spec.kind)) {
    // mots du libellé : on ne retient de la demande que les mots qui existent dans le vocabulaire du catalogue
    const want = tokens(spec.clause).filter((t) => cat.vocab.has(t));
    const hasAll = (r: CatRow) => want.every((t) => tokens(r.libelle).includes(t));
    const strict = rows.filter(hasAll);
    rows = strict;
    if (want.length) checks.push(`mots du libellé : ${want.join(', ')}`);
  } else {
    if (spec.d !== undefined) rows = rows.filter((r) => r.d === spec.d);
    if (spec.l !== undefined) rows = rows.filter((r) => r.l === spec.l);
    if (spec.matiere) rows = rows.filter((r) => matiereOk(spec, r));
    if (spec.zingue) rows = rows.filter((r) => fold(r.finition).includes('zingue'));
    // tige à couper : la plus courte longueur du catalogue qui couvre la coupe demandée
    if (spec.kind === 'tige' && flags.cutMm && spec.l === undefined && rows.length) {
      const longEnough = rows.filter((r) => (r.l ?? 0) >= flags.cutMm!);
      const minL = Math.min(...longEnough.map((r) => r.l ?? Infinity));
      rows = longEnough.filter((r) => r.l === minL);
      notes.push(`coupe de ${flags.cutMm} mm : tige de ${minL} mm, la plus courte qui la couvre`);
    }
  }

  if (!rows.length) {
    findings.push({
      label: 'HORS_CATALOGUE',
      detail: `aucune référence pour « ${describe(spec)} » avec ces attributs (${checks.join(' ; ')})`,
    });
    return out([], []);
  }

  const wanted = [spec.d !== undefined, spec.l !== undefined, !!spec.matiere, !!spec.zingue].filter(Boolean).length;
  const candidates: Candidate[] = rows.map((r) => {
    const reasons = [...checks];
    if (spec.d !== undefined) reasons.push(`Ø${r.d} = Ø demandé`);
    if (spec.l !== undefined) reasons.push(`L${r.l} = longueur demandée`);
    if (spec.matiere) reasons.push(`matière ${r.matiere || '-'} compatible avec « ${spec.matiere} »`);
    if (spec.zingue) reasons.push(`finition ${r.finition}`);
    const score = Math.min(100, 50 + wanted * 12 + (UNSTRUCTURED_KINDS.has(spec.kind) ? 20 : 0));
    return { row: r, score, reasons };
  });

  const byKey = new Map<string, Candidate[]>();
  for (const c of candidates) {
    const k = canonicalKey(c.row);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(c);
  }
  const groups = [...byKey.values()];

  if (groups.length > 1) {
    const vary = (f: (r: CatRow) => unknown) => new Set(groups.map((g) => String(f(g[0].row)))).size > 1;
    const values = (f: (r: CatRow) => string) => [...new Set(groups.map((g) => f(g[0].row)))].join(' / ');
    if (vary((r) => `${r.matiere}|${r.finition}`)) {
      findings.push({ label: 'MATIERE', detail: `matière non précisée : ${values((r) => `${r.matiere} ${r.finition === '-' ? '' : r.finition}`.trim())}` });
    }
    if (vary((r) => r.d) || vary((r) => r.l)) {
      findings.push({ label: 'DIMENSION', detail: `dimension non précisée : ${values((r) => `Ø${r.d ?? '-'}×${r.l ?? '-'}`)}` });
    }
    if (vary((r) => r.norme) || vary((r) => fold(r.sf)) || (UNSTRUCTURED_SF.has(groups[0][0].row.sf) && vary((r) => fold(r.libelle)))) {
      findings.push({ label: 'TYPE', detail: `type non précisé : ${values((r) => r.sf)}` });
    }
    if (!findings.length) findings.push({ label: 'TYPE', detail: 'plusieurs produits possibles' });
  } else if (UNSTRUCTURED_KINDS.has(spec.kind)) {
    notes.push('seule référence du catalogue qui correspond (taille non précisée dans la demande)');
  }
  if (spec.kind === 'ecrou' && !spec.nylstop) notes.push('écrou sans type : hexagonal DIN 934 retenu par défaut (le frein nylstop DIN 985 se demande explicitement)');
  if (spec.kind === 'vis_bois' && flags.terrasse) {
    findings.push({
      label: 'HORS_CATALOGUE',
      detail: 'terrasse = extérieur : toutes les vis bois du catalogue sont zinguées blanc, pas de version inox ou extérieur — à qualifier par un humain',
    });
  }
  return out(candidates, groups);
}
