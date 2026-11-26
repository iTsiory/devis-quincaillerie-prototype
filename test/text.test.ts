import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, parseDims, parseMaterial, parseQuantity, splitClauses, tokens } from '../src/text.ts';
import { canonicalKey } from '../src/data.ts';
import type { CatRow } from '../src/types.ts';

test('fold : casse, accents, virgule décimale, unités collées', () => {
  assert.equal(fold('Vis TÊTE Hexagonale M6x20 ÉCROU'), 'vis tete hexagonale m6x20 ecrou');
  assert.equal(fold('5,5x38'), '5.5x38');
  assert.equal(fold('40mm'), '40 mm');
  assert.equal(fold('Ø6'), 'diam 6');
});

test('tokens : pluriel retiré, « 125x1.0 » donne aussi 125 et 1.0, mots vides ignorés', () => {
  const t = tokens('DISQUE À TRONÇONNER INOX 125X1,0');
  for (const w of ['disque', 'tronconner', 'inox', '125x1.0', '125', '1.0']) assert.ok(t.includes(w), w);
  assert.ok(!t.includes('a'));
  assert.deepEqual(tokens('colliers'), ['collier']);
});

test('libellés de fournisseurs différents, même produit : clé canonique égale', () => {
  const base: CatRow = { ref: 'a', fournisseur: 'X', refFournisseur: '', libelle: 'Collier de serrage inox 20-32', famille: 'F', sf: 'Divers', d: null, l: null, matiere: '', finition: '', norme: '', cond: 1, pa: 1, stock: 1, delai: 1 };
  const b: CatRow = { ...base, ref: 'b', fournisseur: 'Y', libelle: 'COLLIER DE SERRAGE INOX 20-32' };
  assert.equal(canonicalKey(base), canonicalKey(b));
  assert.notEqual(canonicalKey(base), canonicalKey({ ...b, libelle: 'COLLIER DE SERRAGE INOX 32-50' }));
  // pour une famille structurée le libellé ne compte pas : seuls norme, Ø, longueur, matière, finition
  const vis: CatRow = { ...base, sf: 'Vis métaux', norme: 'DIN 933', d: 6, l: 20, matiere: 'Inox A2', finition: 'Inox', libelle: 'Vis tête hexagonale DIN 933 M6x20 A2' };
  assert.equal(canonicalKey(vis), canonicalKey({ ...vis, ref: 'c', libelle: 'VIS TÊTE HEXAGONALE M6 L20 INOX A2 INOX - DIN 933' }));
});

test('quantités : boîtes, pièces, approximations, « chaque », vague, inconnue', () => {
  assert.deepEqual([parseQuantity('20 boites vis chc').qty, parseQuantity('20 boites vis chc').unit], [20, 'boite']);
  assert.equal(parseQuantity('10 bt ecrous m8').qty, 10);
  assert.equal(parseQuantity('il me faut la meme chose en 200 pieces').qty, 200);
  const trentaine = parseQuantity('une trentaine de cartouches');
  assert.equal(trentaine.qty, 30);
  assert.ok(trentaine.approx);
  assert.ok(parseQuantity('500 pieces env').approx);
  assert.ok(parseQuantity('5 boites de chaque').chaque);
  assert.ok(parseQuantity('il m en faut beaucoup').vague);
  assert.equal(parseQuantity('il m en faut beaucoup').qty, undefined);
  assert.ok(parseQuantity('je sais pas combien il en faut').inconnue);
  assert.equal(parseQuantity('12 cylindres europeens 30x30').qty, 12);
});

test('dimensions : M8x30, 5.5x38, M12 x 60, longueurs en m et cm', () => {
  assert.deepEqual(parseDims('vis chc m8x30 inox').pairs, [{ d: 8, l: 30 }]);
  assert.deepEqual(parseDims('autoforeuses 5.5x38').pairs, [{ d: 5.5, l: 38 }]);
  assert.deepEqual(parseDims('vis hexa m12 x 60 et m12 x 80').pairs, [{ d: 12, l: 60 }, { d: 12, l: 80 }]);
  assert.deepEqual(parseDims('tiges filetees m12 de 1 m').diams, [12]);
  assert.equal(parseDims('tiges m12 de 1 m').lengths[0].mm, 1000);
  assert.equal(parseDims('longueur 20 cm').lengths[0].mm, 200);
});

test('matière : inox = A2, 8.8 = acier, ZB = zingué blanc, « fissuré » = vinylester', () => {
  assert.equal(parseMaterial('vis inox a2').matiere, 'inox');
  assert.equal(parseMaterial('din 933 m10x40 8.8 zb').matiere, 'acier88');
  assert.equal(parseMaterial('din 933 m10x40 8.8 zb').zingue, true);
  assert.equal(parseMaterial('beton fissure').matiere, 'vinylester');
  assert.equal(parseMaterial('ecrous et rondelles assortis').assorti, true);
  assert.equal(parseMaterial('ecrous m8').matiere, undefined);
});

test('découpe en clauses : les décimaux ne coupent pas, « M. » coupe sans casser le reste', () => {
  assert.deepEqual(splitClauses('30 bt 5,5x38 + 15 bt 6,3x25, 50 cartouches'), ['30 bt 5.5x38', '15 bt 6.3x25', '50 cartouches']);
});
