import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseSupplier, nbCond, perPiece } from '../src/supplier.ts';
import { needsMarc, price } from '../src/pricing.ts';
import type { CatRow } from '../src/types.ts';

const row = (o: Partial<CatRow>): CatRow => ({ ref: 'R', fournisseur: 'F', refFournisseur: '', libelle: '', famille: '', sf: '', d: null, l: null, matiere: '', finition: '', norme: '', cond: 100, pa: 10, stock: 100, delai: 5, ...o });

test('nbCond : « 8 boîtes » = 8 conditionnements ; « 200 pièces » = ceil(200 / cond)', () => {
  assert.equal(nbCond(row({ cond: 50 }), 8, 'boite'), 8);
  assert.equal(nbCond(row({ cond: 50 }), 200, 'piece'), 4);
  assert.equal(nbCond(row({ cond: 100 }), 150, 'piece'), 2);
});

test('perPiece : compare des conditionnements différents', () => {
  assert.equal(perPiece(row({ cond: 200, pa: 20 })), 0.1);
  const a = row({ ref: 'A', cond: 100, pa: 12 }); // 0,12 /pc
  const b = row({ ref: 'B', cond: 200, pa: 20 }); // 0,10 /pc : moins cher malgré un prix par boîte plus haut
  assert.equal(chooseSupplier([a, b], 2, 'boite').row.ref, 'B');
});

test('le moins cher EN STOCK l’emporte sur un moins cher en rupture', () => {
  const cheapNoStock = row({ ref: 'A', pa: 5, stock: 0 });
  const dearInStock = row({ ref: 'B', pa: 9, stock: 10 });
  assert.equal(chooseSupplier([cheapNoStock, dearInStock], 3, 'boite').row.ref, 'B');
});

test('le stock doit couvrir TOUTE la quantité', () => {
  const small = row({ ref: 'A', pa: 5, stock: 12 });
  const big = row({ ref: 'B', pa: 6, stock: 40 });
  assert.equal(chooseSupplier([small, big], 30, 'piece').row.ref, 'A'); // 30 pièces = 1 cond. : A couvre et est moins cher
  assert.equal(chooseSupplier([small, big], 20, 'boite').row.ref, 'B'); // 20 cond. : A (12) ne couvre pas
});

test('rupture partout : délai le plus court', () => {
  const g = [row({ ref: 'A', stock: 0, delai: 7 }), row({ ref: 'B', stock: 0, delai: 3 }), row({ ref: 'C', stock: 0, delai: 10 })];
  const c = chooseSupplier(g, 5, 'boite');
  assert.equal(c.row.ref, 'B');
  assert.match(c.reason, /délai/);
});

test('prix égal : le délai le plus court départage', () => {
  const g = [row({ ref: 'A', pa: 13.71, delai: 10, stock: 40 }), row({ ref: 'B', pa: 13.71, delai: 3, stock: 40 })];
  assert.equal(chooseSupplier(g, 30, 'boite').row.ref, 'B');
});

test('marque imposée : prioritaire, même plus chère', () => {
  const g = [row({ ref: 'A', fournisseur: 'QUINCAPRO', pa: 5.65 }), row({ ref: 'B', fournisseur: 'FIXALP', pa: 5.1 })];
  assert.equal(chooseSupplier(g, 8, 'boite', 'QUINCAPRO').row.ref, 'A');
  assert.equal(chooseSupplier(g, 8, 'boite', 'AUTRE').row.ref, 'B'); // marque absente du groupe : règle normale
});

test('quantité absente : on choisit quand même le fournisseur, sans inventer de quantité', () => {
  const c = chooseSupplier([row({ ref: 'A', stock: 0 }), row({ ref: 'B', stock: 5, pa: 11 })]);
  assert.equal(c.row.ref, 'B');
  assert.equal(c.nbCond, null);
});

test('prix : marge sur le PV, remise volume, urgence, arrondi', () => {
  assert.equal(price(272.14, 10, false).pvUnit, 388.77); // 30 % : 272,14 / 0,70
  assert.equal(price(272.14, 20, false).pvUnit, 372.79); // 27 % dès 20 cond.
  assert.equal(price(272.14, 50, false).margePts, 25); // 25 % dès 50 cond.
  assert.equal(price(100, 1, true).margePts, 35); // urgence +5
  assert.equal(price(5.65, 8, false).total, 64.56); // 8,07 × 8
});

test('validation Marc : > 5 000 € HT ou marge < 15 %', () => {
  assert.equal(needsMarc([price(10, 1, false)], 4999.99).needed, false);
  assert.equal(needsMarc([price(10, 1, false)], 5000.01).needed, true);
  assert.equal(needsMarc([{ ...price(10, 1, false), margePts: 14 }], 100).needed, true);
});
