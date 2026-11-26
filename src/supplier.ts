// Choix du fournisseur parmi des références équivalentes.
// Règle écrite : « le moins cher en stock ; si rupture, délai fournisseur le plus court ; certains clients exigent une marque ».
import type { CatRow, Unit } from './types.ts';

/** Nombre de conditionnements à commander pour cette référence. « 8 boîtes » = 8 conditionnements ; « 200 pièces » = ceil(200 / cond). */
export function nbCond(row: CatRow, qty: number, unit: Unit | undefined): number {
  return unit === 'boite' ? qty : Math.ceil(qty / row.cond);
}

/** Prix d'achat par pièce : seul comparable entre fournisseurs dont le conditionnement diffère. */
export function perPiece(row: CatRow): number {
  return row.pa / row.cond;
}

export interface SupplierChoice {
  row: CatRow;
  nbCond: number | null;
  reason: string;
}

const EPS = 1e-9;

export function chooseSupplier(group: CatRow[], qty?: number, unit?: Unit, brand?: string): SupplierChoice {
  if (!group.length) throw new Error('groupe vide');
  const need = (r: CatRow) => (qty === undefined ? 1 : nbCond(r, qty, unit));
  const result = (row: CatRow, reason: string): SupplierChoice => ({ row, nbCond: qty === undefined ? null : need(row), reason });
  const tag = (r: CatRow) => `${r.ref} ${r.fournisseur}`;

  if (brand) {
    const preferred = group.find((r) => r.fournisseur === brand);
    if (preferred) {
      const ok = preferred.stock >= need(preferred);
      return result(preferred, `marque imposée par le client (${brand}, vue dans ses devis passés)${ok ? '' : ` — stock ${preferred.stock} insuffisant, délai ${preferred.delai} j`}`);
    }
  }
  const byPrice = (a: CatRow, b: CatRow) =>
    perPiece(a) - perPiece(b) > EPS ? 1 : perPiece(b) - perPiece(a) > EPS ? -1 : a.delai - b.delai || a.ref.localeCompare(b.ref);
  const covering = group.filter((r) => r.stock >= need(r));
  if (covering.length) {
    const best = [...covering].sort(byPrice)[0];
    const others = covering.filter((r) => r !== best);
    const why = others.length
      ? `moins cher par pièce parmi ${covering.length} réf. en stock (${perPiece(best).toFixed(4)} €/pc${others.some((r) => Math.abs(perPiece(r) - perPiece(best)) < EPS) ? ', égalité départagée par le délai' : ''})`
      : 'seule référence dont le stock couvre la quantité';
    return result(best, `${tag(best)} : ${why}`);
  }
  const byDelay = [...group].sort((a, b) => a.delai - b.delai || byPrice(a, b));
  return result(byDelay[0], `${tag(byDelay[0])} : stock insuffisant partout, délai fournisseur le plus court (${byDelay[0].delai} j)`);
}
