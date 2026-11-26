# Rapport — Cas pratique Acme, livrable n°2 (prototype)

## 1. Écarts de l'étape 1 (note « Analyse des données »)
55 contrôles : 52 confirmés, **3 faux** (note non corrigée, détail dans `data/VERIFICATION.md`) :
- Produits distincts : note ≈ 217, réel **224** (217 = on ignore le libellé des familles sans attribut : −7).
- Écart de prix entre fournisseurs, médiane : note ~1 %, réel **7,0 %** (par pièce).
- Écart de prix maximum : note ~17 %, réel **24,6 %** (17 % = max de la seule famille « Divers »).

## 2. Ce que fait le prototype
Voir `README.md`. Texte brut → lignes → candidats scorés → groupes d'équivalents → fournisseur → conditionnements → prix → drapeau Marc → DEVIS / QUESTION / ROUTAGE avec raison. Sans clé ni réseau. LLM : adaptateur optionnel (`src/llm.ts`), désactivé, non testé.

## 3. Les 10 demandes (sortie obtenue)
| Demande | Décision | Manquants / motif | Marc | Total HT | Juste ? |
|---|---|---|---|---|---|
| DEM-01 | DEVIS | — (3 lignes ; vis CHC 20 cond., écrous et rondelles chez FIXALP) | OUI (> 5 000 €) | 8 004,30 € | oui |
| DEM-02 | DEVIS | — (marque imposée QUINCAPRO, 8 cond.) | non | 64,56 € | oui |
| DEM-03 | QUESTION | DIMENSION (longueur de scellement « à peu près 200 mm ») | non | — | oui |
| DEM-04 | ROUTAGE | CLIENT, HORS_CATALOGUE, TYPE (+ QUANTITE en trop) | — | — | **faux** |
| DEM-05 | DEVIS | — (DIN 933 M10x40 A2, 4 cond.) | non | 1 514,12 € | oui |
| DEM-06 | ROUTAGE | PRIX_REFERENCE (marché) ; 3 lignes identifiées, stock insuffisant | — | — | oui |
| DEM-07 | ROUTAGE | QUANTITE, ALIGNEMENT (−20 % concurrent) | — | — | oui |
| DEM-08 | ROUTAGE | QUANTITE, DIMENSION, CONSEIL, HORS_CATALOGUE (terrasse) | — | — | **faux** (12 candidats listés, attendu aucun) |
| DEM-09 | ROUTAGE | PRIX_REFERENCE (« même tarif ») ; 3 lignes identifiées | — | — | oui |
| DEM-10 | ROUTAGE | MATIERE, PROCESS ; 5 lignes | — | — | oui |

## 4. Taux mesurés (`npm run eval`)
- 1re mesure (`docs/eval-run1-avant-correctif.txt`) : tout juste 7/10, quantités 19/24, 6 échecs.
- **Après correctif** : tout juste **8/10**. Décision 10/10, manquants exacts 9/10, référence choisie 23/24, quantité en cond. 23/24, marge et PV 8/8, total HT 10/10, drapeau Marc 10/10, validité 10/10, nombre de lignes 10/10. Étiquettes « manquants » : précision 93 % (14/15), rappel 100 % (14/14).
- Correctif unique entre les deux mesures : « N boîtes de chaque » = N cond. même si la référence est ambiguë (`pipeline.ts`), un oubli réel.
- Non corrigés : DEM-04 et DEM-08 (désaccords de convention avec la vérité terrain).
- Vérité terrain jamais retouchée après le matcher ; seule correction avant : `valide_marc` DEM-06/09 `false` → `null`.

**Risque de sur-ajustement : les règles ont été écrites en lisant ces 10 demandes ; 80 % ne dit rien de la performance sur des demandes nouvelles.**

## 5. Tests
`npm test` : **17 tests, 17 réussis, 0 échec** (normalisation, quantités, dimensions, matière, clés canoniques, choix fournisseur, prix, validation Marc). Exécutés dans le Terminal du Mac (journal `docs/execution-terminal-tests-eval.log`, `EXIT=0`). Terminal n'est pas passé au premier plan ; état `RUNNING`, aucun `RELAUNCHED` ; fenêtre fermée toute seule (`CLOSED`).

## 5 bis. Typecheck (ajouté après coup)
`typescript` 7.0.2 et `@types/node` en devDependencies, `npm run typecheck` = `tsc --noEmit` (tsconfig `strict`, `erasableSyntaxOnly`, 14 fichiers `src/` + `test/`). Résultat : **0 erreur de types, 0 corrigée** : aucun code modifié. Contrôle que le typecheck détecte bien : une erreur volontaire (`const bad: number = "x"`) dans un fichier temporaire a été signalée (TS2322) puis supprimée. Après installation, `npm run typecheck`, `npm test` (17/17) et `npm run eval` (8/10, tableau identique à la lettre à la mesure précédente, comparé par `diff`) ont tourné dans le Terminal du Mac, `EXIT=0` (`docs/execution-terminal-typecheck-tests-eval.log`).

## 6. Commits (locaux, aucun remote, aucun push)
- a7b4d23 Étape 1 : export JSON et vérification de la note
- 3f467d2 Vérité terrain des 10 demandes, écrite avant le matcher
- c226561 Étape 2 : prototype TypeScript
- 3f56fd9 Rapport final et journaux de mesure
- (+ typecheck, voir `git log`)

## 7. Non vérifié
- Adaptateur LLM jamais exécuté (vérifié seulement par `tsc`).
- Aucun test sur des demandes inconnues ; généralisation inconnue.
- Pièces jointes (photos) non lisibles ; prix de marché et prix de référence absents.
- Hypothèses de prix à valider (marge sur PV, urgence +5, remise par ligne, écrou DIN 934 par défaut, tige 1 m, terrasse hors catalogue).

## 8. Limites
Règles et lexique calés sur 10 demandes ; regex fragiles à d'autres tournures ; pas de répartition d'une quantité globale sur plusieurs lignes (volontairement posée en question) ; pas de gestion des unités hors boîte/pièce ; pas d'accès SAP.
