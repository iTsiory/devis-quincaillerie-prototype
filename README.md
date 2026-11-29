# Prototype Acme — demande → références SAP → devis ou question

Challenge traité : **la correspondance demande → référence(s) du catalogue**, puis choix du fournisseur et sortie « brouillon de devis » ou « question à poser ».

## Lancer

Prérequis : **Node ≥ 24** (testé sur 26.5 ; Node exécute le TypeScript directement, sans compilation). Pas de clé d'API ; **aucune dépendance à l'exécution**. Seule l'installation télécharge les deux dépendances de développement (`typescript`, `@types/node`), utilisées par le typecheck.

Après avoir cloné le dépôt, depuis sa racine :

```sh
npm ci                 # 1. installation
npm test               # 2. tests unitaires (node:test)
npm run eval           # 3. mesure contre data/attendu.json
```

Autres commandes :

```sh
npm start              # les 10 demandes, analyse détaillée
npm start -- DEM-03    # une seule demande (option --json pour la sortie brute)
npm run typecheck      # tsc --noEmit, mode strict
```

## Ce que ça fait

Pour chaque demande (texte brut) : lignes extraites (produit, Ø, longueur, matière, quantité) → références candidates avec score et raison → regroupement des références équivalentes entre fournisseurs → fournisseur choisi (moins cher **par pièce** parmi ceux dont le stock couvre la quantité, égalité au délai ; rupture partout : délai le plus court ; marque imposée par le client = celle de son dernier achat) → nombre de conditionnements → prix selon les règles → drapeau « validation Marc » → décision **DEVIS / QUESTION AU CLIENT / ROUTAGE HUMAIN**, avec la raison.

Une information absente du texte n'est jamais inventée : elle est listée comme manquante (QUANTITE, MATIERE, DIMENSION, TYPE, CLIENT…).

Fichiers : `src/text.ts` (normalisation), `extract.ts` (lignes), `match.ts` (correspondance), `supplier.ts`, `pricing.ts`, `pipeline.ts`, `compose.ts` (devis/question/routage), `eval.ts`. `src/llm.ts` : adaptateur LLM **optionnel, non utilisé par défaut** — il reçoit une fonction `complete` de l'appelant, ne lit aucune clé ni variable d'environnement, et ne sert qu'à l'extraction.

## Hypothèses prises (à valider avec le métier)

- Marge calculée sur le **prix de vente** (PV = PA / (1 − m)), comme la colonne « Marge % » de l'historique ; la règle écrite « 30 % sur prix d'achat » donnerait 23,1 % sur PV.
- Marge 30 pts ; remise volume −3 pts dès 20 conditionnements, −5 dès 50 (par ligne) ; urgence +5 pts ; plancher 10 %.
- Validation Marc : total HT > 5 000 € ou marge < 15 %. Validité 30 jours (60 pour la Collectivité).
- « N boîtes » = N conditionnements ; « N pièces » = ⌈N / conditionnement⌉.
- Écrou sans type → DIN 934. Tige à couper : la plus courte longueur du catalogue qui couvre la coupe (60 × 200 mm = 12 m → 12 tiges de 1 m). Vis bois pour terrasse → HORS_CATALOGUE (tout le catalogue est zingué blanc).

## Résultats mesurés (10 demandes)

Vérité terrain `data/attendu.json`, écrite **avant** le matcher (commit 3f467d2) et non retouchée pour faire monter le score (seule correction, avant le matcher : `valide_marc` DEM-06/09 de `false` à `null`, le prix de référence étant inconnu).

| | 1re mesure | après correctif |
|---|---|---|
| Demandes **tout juste** | 7/10 | **8/10** |
| Décision (devis / question / routage) | 10/10 | 10/10 |
| Manquants exacts | — | 9/10 |
| Lignes : référence choisie | — | 23/24 |
| Lignes : quantité en conditionnements | 19/24 | 23/24 |
| Marge et PV unitaire | — | 8/8 |
| Total HT, drapeau Marc, validité | — | 10/10 |

Entre les deux mesures, **un seul correctif**, un oubli réel : « 5 boîtes de chaque » (DEM-10) donne 5 conditionnements même quand la référence reste ambiguë. La sortie de la 1re mesure est conservée dans `docs/eval-run1-avant-correctif.txt`.

**Deux échecs laissés tels quels** (désaccords de convention, pas des bugs évidents) :
- DEM-04 : le prototype ajoute QUANTITE (« 500 pièces env. » vaut pour deux lignes sans répartition) ; la vérité terrain ne la liste pas.
- DEM-08 : le prototype liste 12 vis à bois candidates pour « vis pour bois, terrasse », la vérité terrain n'en met aucune.

## ⚠️ Risque de sur-ajustement

Les règles ont été écrites **en lisant ces mêmes 10 demandes** (lexique, clauses, tige « 1 m », terrasse, « assortis »…). Ces taux mesurent la fidélité aux cas vus, **pas** la performance sur des demandes nouvelles : sur 10 cas, un 80 % ne dit rien de fiable de la généralisation. Aucun test sur des demandes inconnues n'a été fait.

## Ce que ça ne fait pas

- Pas de lecture des pièces jointes (photos) : seule une transcription d'étiquette entre « » est lue.
- Pas de prix de marché ni de prix de référence (marché public, « même tarif ») : routage humain.
- Pas d'envoi, pas de connexion au SAP, pas de base : tout vient des JSON de `data/`.
- Adaptateur LLM (`src/llm.ts`) non testé en conditions réelles.

## Non vérifié

- Adaptateur LLM jamais exécuté (seulement vérifié par `tsc`).
- Aucun test sur des demandes inconnues ; généralisation inconnue.
- Pièces jointes, prix de marché et prix de référence : hors périmètre.
- Hypothèses de prix à valider avec le métier.

**Vérifié** : `npm run typecheck` (TypeScript 7.0.2, `strict`, 14 fichiers `src/` et `test/`) : **0 erreur** ; 17/17 tests ; eval 8/10, identique avant et après l'ajout du typecheck.
