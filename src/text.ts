// Normalisation du texte et analyseurs élémentaires (quantités, dimensions, matière).
// Tout travaille sur du texte « replié » : minuscules, sans accents, virgule décimale -> point.
import type { Mat, Unit } from './types.ts';

const STOP = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'en', 'pour', 'a', 'd', 'l', 'au', 'aux',
  'avec', 'sur', 'dans', 'mon', 'ma', 'mes', 'je', 'il', 'me', 'te', 'vous', 'nous', 'merci', 'svp', 'stp',
]);

/** minuscules, accents retirés, « 5,5 » -> « 5.5 », « 40mm » -> « 40 mm », espaces réduits. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/ø/g, ' diam ')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)(mm|cm|ml|pcs?|bt)\b/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function stem(t: string): string {
  return t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t;
}

/** Jetons significatifs d'un texte (pluriel retiré, « 125x1.0 » donne aussi « 125 » et « 1.0 »). */
export function tokens(s: string): string[] {
  const out = new Set<string>();
  for (const raw of fold(s).split(/[^a-z0-9.\-]+/)) {
    const t = raw.replace(/^[.\-]+|[.\-]+$/g, '');
    if (!t || STOP.has(t)) continue;
    out.add(stem(t));
    const m = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(t);
    if (m) {
      out.add(m[1]);
      out.add(m[2]);
    }
  }
  return [...out];
}

// ---------------------------------------------------------------- quantités

export interface Quantity {
  qty?: number;
  unit?: Unit;
  approx: boolean;
  vague: boolean;
  chaque: boolean;
  inconnue: boolean;
  /** Texte consommé par la quantité (à retirer pour garder la description du produit). */
  text?: string;
}

const APPROX_WORDS: Record<string, number> = {
  dizaine: 10, douzaine: 12, quinzaine: 15, vingtaine: 20, trentaine: 30,
  quarantaine: 40, cinquantaine: 50, centaine: 100,
};
const COUNT_NOUNS =
  'cylindres?|cadenas|colliers?|tiges?|chevilles?|vis|ecrous?|rondelles?|forets?|disques?|mastics?|cartouches?';

export function parseQuantity(c: string): Quantity {
  const q: Quantity = {
    approx: /\b(env\.?|environ|a peu pres)\b/.test(c),
    vague: /\b(beaucoup|pas mal|plein)\b/.test(c),
    chaque: /\bchaque\b/.test(c),
    inconnue: /\bsais pas combien\b|\bcombien (il )?(en )?faut\b/.test(c),
  };
  let m: RegExpExecArray | null;
  if ((m = /\bune (dizaine|douzaine|quinzaine|vingtaine|trentaine|quarantaine|cinquantaine|centaine)\b(?:\s+de)?(?:\s+(boites?|cartouches?|pieces?))?/.exec(c))) {
    q.qty = APPROX_WORDS[m[1]];
    q.unit = m[2]?.startsWith('boite') ? 'boite' : 'piece';
    q.approx = true;
    q.text = m[0];
  } else if ((m = /\b(\d+)\s*(boites?|btes?|bt)\b/.exec(c))) {
    q.qty = Number(m[1]);
    q.unit = 'boite';
    q.text = m[0];
  } else if ((m = /\b(\d+)\s*(cartouches?|pieces?|pcs?|pc|unites?)\b/.exec(c))) {
    q.qty = Number(m[1]);
    q.unit = 'piece';
    q.text = m[0];
  } else if ((m = new RegExp(`\\b(\\d+)\\s+(?:de\\s+)?(?:${COUNT_NOUNS})\\b`).exec(c))) {
    q.qty = Number(m[1]);
    q.unit = 'piece';
    q.text = m[1]; // on ne retire que le nombre : le nom du produit reste dans la description
  }
  return q;
}

// ---------------------------------------------------------------- dimensions

export interface Dims {
  pairs: { d: number; l: number }[];
  diams: number[];
  lengths: { mm: number; afterLongueur: boolean }[];
}

export function parseDims(c: string): Dims {
  const pairs: Dims['pairs'] = [];
  for (const m of c.matchAll(/\bm\s?(\d+(?:\.\d+)?)\s*[x*]\s*(\d+(?:\.\d+)?)\b/g)) pairs.push({ d: +m[1], l: +m[2] });
  if (!pairs.length) {
    for (const m of c.matchAll(/\b(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\b/g)) pairs.push({ d: +m[1], l: +m[2] });
  }
  const diams: number[] = [];
  if (!pairs.length) {
    for (const m of c.matchAll(/\bm\s?(\d+(?:\.\d+)?)\b(?!\s*[x*])/g)) diams.push(+m[1]);
    for (const m of c.matchAll(/\btiges?(?:\s+filetees?)?\s+en\s+(\d+(?:\.\d+)?)\b/g)) diams.push(+m[1]);
    for (const m of c.matchAll(/\bdiam\s*(\d+(?:\.\d+)?)\b/g)) diams.push(+m[1]);
  }
  const lengths: Dims['lengths'] = [];
  for (const m of c.matchAll(/\b(\d+(?:\.\d+)?)\s*(m|cm)\b/g)) {
    const before = c.slice(Math.max(0, (m.index ?? 0) - 16), m.index ?? 0);
    lengths.push({ mm: m[2] === 'm' ? +m[1] * 1000 : +m[1] * 10, afterLongueur: /longueur\s*(de\s*)?$/.test(before) });
  }
  return { pairs, diams: [...new Set(diams)], lengths };
}

// ---------------------------------------------------------------- matière

export interface Material {
  matiere?: Mat;
  zingue: boolean;
  assorti: boolean;
}

export function parseMaterial(c: string): Material {
  let matiere: Mat | undefined;
  if (/\binox\b|\ba2\b|\ba4\b/.test(c)) matiere = 'inox';
  else if (/\b8\.8\b/.test(c)) matiere = 'acier88';
  else if (/vinylester|fissur/.test(c)) matiere = 'vinylester';
  else if (/polyester/.test(c)) matiere = 'polyester';
  else if (/\bacier\b/.test(c)) matiere = 'acier';
  return {
    matiere,
    zingue: /\bzb\b|\bzing\w*|\bzinc\b/.test(c),
    assorti: /\bassorti\w*/.test(c),
  };
}

/** Découpe en clauses : virgule, point-virgule, « + », fin de phrase (pas les décimaux), retour ligne. */
export function splitClauses(message: string): string[] {
  return message
    .replace(/(\d),(\d)/g, '$1.$2')
    .split(/[,;+\n?!]|\.(?=\s|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}
