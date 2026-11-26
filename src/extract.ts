// Extraction par règles : texte brut -> lignes demandées (produit, dimensions, matière, quantité) + drapeaux.
// Rien n'est inventé : ce qui n'est pas dans le texte reste `undefined` et sera listé comme manquant.
import { fold, parseDims, parseMaterial, parseQuantity, splitClauses } from './text.ts';
import type { Quantity } from './text.ts';
import type { Demande, Extraction, Flags, Kind, Spec } from './types.ts';

/** Familles sans attribut structuré : on ne lit ni Ø ni longueur dans le texte, seulement des mots. */
export const UNSTRUCTURED_KINDS = new Set<Kind>(['cylindre', 'cadenas', 'collier', 'mastic', 'disque']);

const LEXICON: [Kind, RegExp][] = [
  ['chc', /\bchc\b|six pans creux|\bdin ?912\b|tete cylindrique/],
  ['fhc', /\bfhc\b|\bdin ?7991\b|tete fraisee/],
  ['hexa', /\bdin ?933\b|\bvis\b[^,.;+]{0,14}\bhexa\w*|tete hexa\w*/],
  ['vis_bois', /\bvis\b[^,.;+]{0,14}\bbois\b|\bchipboard\b|\bvis agglo/],
  ['autoforeuse', /\bautoforeuses?\b|\bautoperc\w+|\bvis bardage\b|\bdin ?7504/],
  ['ecrou', /\becrous?\b|\bnylstop\b|\bdin ?934\b|\bdin ?985\b/],
  ['rondelle', /\brondelles?\b|\bdin ?125\b/],
  ['tige', /\btiges?\b|\bdin ?976\b/],
  ['resine', /\bresine\b|scellement chimique/],
  ['mastic', /\bmastics?\b|\bms polymere\b/],
  ['cylindre', /\bcylindres?\b/],
  ['cadenas', /\bcadenas\b/],
  ['collier', /\bcolliers?\b/],
  ['foret', /\bforets?\b/],
  ['disque', /\bdisques?\b/],
  ['cheville', /\bchevilles?\b/],
];

export function detectFlags(message: string): Flags {
  const c = fold(message);
  const pct = /(\d+)\s*%[^.?!]*moins cher/.exec(c);
  const scel = /(\d+)\s*scellements?/.exec(c);
  const cut = /longueur\s*(?:de\s*)?(\d+(?:\.\d+)?)\s*(cm|mm|m)\b/.exec(c);
  const valid = /valable\s+(\d+)\s*jours/.exec(c);
  return {
    urgent: /\burgent\w*|\burgence\b|\basap\b/.test(c),
    alignement:
      /\b(t'?aligner|s'aligner|aligner|alignement)\b|\d+\s*%[^.?!]*moins cher/.test(c)
        ? { pct: pct ? Number(pct[1]) : undefined }
        : null,
    conseil: /\bconseill\w*|\bconseil\b|\brecommand\w*/.test(c),
    prixRef: /\bnotre marche\b|\bmarche public\b|dans le cadre de (notre|du) marche/.test(c)
      ? 'marche'
      : /\bmeme (tarif|prix)\b|\b(tarif|prix) habituel\b|\bcomme d'habitude\b/.test(c)
        ? 'habituel'
        : null,
    process: /\bfaut-il passer par\b|\bbon de commande\b|\bprocedure\b|\bcomment (faire|proceder)\b/.test(c),
    rappel: /\btu me rappelles\b|\bme rappeler\b|\brappelez\b/.test(c),
    delaiDemande: /\bdelai\b/.test(c),
    sameAsLast: /\bcomme la derniere (fois|commande)\b|\bcomme avant\b/.test(c),
    placo: /\bplaco\b|plaque de platre|\bba ?13\b/.test(c),
    terrasse: /\bterrasse\b|\bexterieur\b/.test(c),
    scellements: scel ? Number(scel[1]) : undefined,
    cutApprox: /longueur[^.?!]*\b(a peu pres|environ|env)\b/.test(c),
    cutMm: cut ? (cut[2] === 'm' ? +cut[1] * 1000 : cut[2] === 'cm' ? +cut[1] * 10 : +cut[1]) : undefined,
    validiteDemandee: valid ? Number(valid[1]) : undefined,
  };
}

function findKinds(c: string): Kind[] {
  const hits: { kind: Kind; index: number }[] = [];
  for (const [kind, re] of LEXICON) {
    const m = re.exec(c);
    if (m) hits.push({ kind, index: m.index });
  }
  let kinds = hits;
  // « résine pour scellement de tiges filetées » : la tige est le support, pas une ligne demandée
  if (kinds.some((h) => h.kind === 'resine') && /scellements? d[e']/.test(c)) kinds = kinds.filter((h) => h.kind !== 'tige');
  const out = kinds.sort((a, b) => a.index - b.index).map((h) => h.kind);
  if (!out.length && /\bvis\b/.test(c)) return [/\bplaco\b|plaque de platre|\bba ?13\b/.test(c) ? 'vis_placo' : 'vis'];
  return out;
}

interface State {
  specs: Spec[];
  lastKind?: Kind;
}

function newSpec(kind: Kind, c: string, q: Quantity, source: Spec['source']): Spec {
  const clause = q.text ? c.replace(q.text, ' ').replace(/\s+/g, ' ').trim() : c;
  return { kind, clause, source, notes: [] };
}

function applyQty(s: Spec, q: Quantity): void {
  if (q.qty !== undefined) {
    s.qty = q.qty;
    s.unit = q.unit;
    if (q.approx) s.approx = true;
  }
}

function dimsFor(kind: Kind, c: string): { d?: number; l?: number }[] {
  if (UNSTRUCTURED_KINDS.has(kind) || kind === 'resine') return [{}];
  const dims = parseDims(c);
  let list: { d?: number; l?: number }[] = dims.pairs.length ? dims.pairs : dims.diams.map((d) => ({ d }));
  if (kind === 'foret' && !list.length) {
    const m = /\bforets?\b(?:\s+[a-z]+){0,2}?\s+(\d+(?:\.\d+)?)(?:\s+et\s+(\d+(?:\.\d+)?))?/.exec(c);
    if (m) list = [m[1], m[2]].filter(Boolean).map((v) => ({ d: Number(v) }));
  }
  if (!list.length) list = [{}];
  const free = dims.lengths.filter((x) => !x.afterLongueur);
  if (kind === 'tige' && free.length === 1) list = list.map((x) => ({ ...x, l: free[0].mm }));
  return list;
}

function isCompetitorClause(c: string): boolean {
  return /\bchez \w+\b/.test(c) && /moins cher|me font|me fait|propose/.test(c);
}

function processClause(raw: string, st: State, source: Spec['source']): void {
  const c = fold(raw);
  if (!c || isCompetitorClause(c)) return;
  const q = parseQuantity(c);
  if (source === 'pj') {
    // « 50 pcs » sur une étiquette est le contenu de la boîte, pas la quantité demandée
    q.qty = undefined;
    q.unit = undefined;
    q.text = undefined;
  }
  const mat = parseMaterial(c);
  const kinds = findKinds(c);

  const decorate = (s: Spec): Spec => {
    if (mat.matiere) s.matiere = mat.matiere;
    if (mat.zingue) s.zingue = true;
    if (mat.assorti) s.assorti = true;
    if (kinds.includes('ecrou') && /nylstop|\bfrein|\bdin ?985\b/.test(c) && s.kind === 'ecrou') s.nylstop = true;
    applyQty(s, q);
    if (q.qty === undefined) {
      if (q.vague) s.qtyVague = true;
      if (q.inconnue) s.qtyInconnue = true;
    }
    return s;
  };

  if (kinds.length) {
    const dimList = dimsFor(kinds[0], c);
    if (kinds.length === 1) {
      for (const dm of dimList) st.specs.push(decorate({ ...newSpec(kinds[0], c, q, source), ...dm }));
    } else {
      for (const k of kinds) st.specs.push(decorate({ ...newSpec(k, c, q, source), ...dimsFor(k, c)[0] }));
    }
    st.lastKind = kinds[kinds.length - 1];
    return;
  }

  const dims = parseDims(c);
  const hasDims = dims.pairs.length > 0 || dims.diams.length > 0;
  const lacking = st.specs.filter((s) => s.qty === undefined);
  if (hasDims && st.lastKind && (q.qty !== undefined || dims.pairs.length > 0)) {
    // « 15 bt 6,3x25 » : même famille que la ligne précédente
    for (const dm of dimsFor(st.lastKind, c)) st.specs.push(decorate({ ...newSpec(st.lastKind, c, q, source), ...dm }));
  } else if (q.qty !== undefined) {
    if (q.chaque || lacking.length <= 1) {
      for (const s of lacking) applyQty(s, q);
    } else {
      for (const s of lacking) s.qtyAmbigue = `${q.qty} ${q.unit === 'boite' ? 'boîtes' : 'pièces'} pour ${lacking.length} lignes : répartition non précisée`;
    }
  } else if (q.vague || q.inconnue) {
    for (const s of lacking) {
      if (q.vague) s.qtyVague = true;
      if (q.inconnue) s.qtyInconnue = true;
    }
  } else if ((mat.matiere || mat.zingue) && st.specs.length) {
    // « en inox cette fois » : remplace la matière de la ligne précédente (ici issue de la pièce jointe)
    const last = st.specs[st.specs.length - 1];
    if (mat.matiere) last.matiere = mat.matiere;
    last.zingue = mat.zingue;
    last.notes.push(`matière remplacée par la demande : « ${raw.trim()} »`);
  }
}

/** Extracteur par défaut : règles, sans réseau, sans clé. */
export function extract(d: Demande): Extraction {
  const st: State = { specs: [] };
  const flags = detectFlags(d.message);

  // La pièce jointe n'est lue que si elle transcrit une étiquette entre « » (la photo elle-même n'est pas lisible).
  const pj = /«([^»]+)»/.exec(d.pj)?.[1];
  if (pj) for (const cl of splitClauses(pj)) processClause(cl, st, 'pj');
  for (const cl of splitClauses(d.message)) processClause(cl, st, 'texte');

  for (const s of st.specs) {
    if (flags.sameAsLast && s.source === 'texte') s.sameAsLast = true;
    if (flags.placo && s.kind === 'cheville') s.placo = true;
  }
  // « écrous et rondelles assortis » : le diamètre est celui des vis, s'il est unique ; la matière reste inconnue
  const diams = new Set(st.specs.filter((s) => !s.assorti && s.d !== undefined).map((s) => s.d));
  for (const s of st.specs) {
    if (s.assorti && s.d === undefined && diams.size === 1) {
      s.d = [...diams][0];
      s.notes.push(`« assortis » : Ø${s.d} repris des vis de la demande`);
    }
  }
  return { specs: st.specs, flags };
}
