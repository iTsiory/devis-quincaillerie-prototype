# VERIFICATION — chiffres de la note « Analyse des données » recalculés sur les lignes brutes

Source : `data/acme.xlsx` → `data/*.json` (`scripts/export_xlsx.py`). Recalcul : `python3 -I scripts/verification.py` (stdlib, lecture seule). La note n'est PAS corrigée ; les écarts sont listés ici.

**55 affirmations/contrôles : 52 confirmées, 0 confirmées avec réserve, 3 fausses.**

## Écarts

- **Produits distincts** — la note dit ≈ 217 ; réel : 224 (clé = sous-famille + norme + Ø + longueur + matière + finition, + libellé normalisé pour Divers/Mastics/Mousses/Disques, qui n'ont aucun attribut). 217 est exactement ce qu'on obtient si on ignore le libellé pour ces familles (217 avec la clé tronquée) : les 7 produits « Divers » (charnière, paumelle, cylindre, cadenas, serrure, équerre, collier) tombent en 1 et les 2 mastics en 1, soit −7 (hypothèse expliquant l'écart, reproduite par le calcul). Avec le conditionnement dans la clé : 248.
- **Écart de prix entre fournisseurs — médiane** — la note dit ~ 1 % ; réel : 7,0 % (prix par pièce, (max−min)/min, 171 produits multi-fournisseurs, dont 55 à écart nul ; médiane des seuls écarts non nuls : 11,2 % ; par conditionnement : 8,2 %)
- **Écart de prix entre fournisseurs — maximum** — la note dit ~ 17 % ; réel : 24,6 % (138,9 % par conditionnement car 24 produits n'ont pas le même conditionnement chez tous les fournisseurs, ex. boîte de 100 vs 200)

## Détail

| Section | Chiffre | Note | Réel (recalculé) | Verdict | Méthode |
|---|---|---|---|---|---|
| Historique | Nombre de devis | 60, 1 ligne par devis | 60 lignes, 60 N° distincts | confirmé | len(lignes) et N° devis uniques |
| Historique | Période | 02/09 → 20/11/2026 | 2026-09-02 → 2026-11-20 | confirmé | min/max de la colonne Date |
| Historique | Gagnés / perdus / sans réponse | 27 / 22 / 11 | 27 / 22 / 11 | confirmé | comptage de la colonne Statut |
| Historique | Marge moyenne | 27,6 % | 27,6 % (moyenne simple des 60 lignes) ; 28,8 % pondérée par le montant | confirmé | moyenne de la colonne « Marge % » ; pondérée = Σ(PV−PA)×qté / Σ montant |
| Historique | Base de calcul de la « Marge % » | prix de VENTE, 60/60 lignes | (PV−PA)/PV vaut « Marge % » sur 60/60 lignes ; (PV−PA)/PA sur 0/60 | confirmé | recalcul des deux formules à 1e-3 près |
| Historique | PA+30 % en marge sur PV | 23 % | 23,1 % | confirmé | 0,30/1,30 = 23,08 % (arithmétique) |
| Historique | Montant HT = qté × PV unitaire (donnée utile au prototype) | (non cité) | 60/60 lignes | confirmé | recalcul |
| Canal | WhatsApp commercial | 1 gagné(s) sur 14 | 1 gagné(s) sur 14 | confirmé | comptage Statut par « Canal d'arrivée » |
| Canal | SMS commercial | 8 gagné(s) sur 14 | 8 gagné(s) sur 14 | confirmé | comptage Statut par « Canal d'arrivée » |
| Canal | Téléphone | 8 gagné(s) sur 13 | 8 gagné(s) sur 13 | confirmé | comptage Statut par « Canal d'arrivée » |
| Canal | Email direct commercial | 4 gagné(s) sur 7 | 4 gagné(s) sur 7 | confirmé | comptage Statut par « Canal d'arrivée » |
| Canal | Email contact@ | 6 gagné(s) sur 12 | 6 gagné(s) sur 12 | confirmé | comptage Statut par « Canal d'arrivée » |
| Canal | WhatsApp : part du montant chiffré | 42 % (47 k€ sur 112 k€) | 42,4 % (47 319 € sur 111 703 €) | confirmé | Σ Montant HT du canal / Σ Montant HT total (toutes issues confondues) |
| Canal | WhatsApp + SMS « perso » | 28 devis sur 60 | 28 devis | confirmé | 14 + 14. Réserve : « perso » est une inférence (onglet Commerciaux : « WhatsApp perso »), le champ Canal dit seulement « commercial » |
| Délai | Délai de réponse ≤ 1 h | 2 gagné(s) sur 7 | 2 sur 7 | confirmé | tranches sur la colonne Délai de réponse (h) ; valeurs présentes : 1h×7, 2h×8, 4h×12, 6h×4, 24h×5, 30h×9, 48h×7, 72h×8 |
| Délai | Délai de réponse 2–4 h | 10 gagné(s) sur 20 | 10 sur 20 | confirmé | tranches sur la colonne Délai de réponse (h) ; valeurs présentes : 1h×7, 2h×8, 4h×12, 6h×4, 24h×5, 30h×9, 48h×7, 72h×8 |
| Délai | Délai de réponse 5–24 h | 6 gagné(s) sur 9 | 6 sur 9 | confirmé | tranches sur la colonne Délai de réponse (h) ; valeurs présentes : 1h×7, 2h×8, 4h×12, 6h×4, 24h×5, 30h×9, 48h×7, 72h×8 |
| Délai | Délai de réponse 25–48 h | 7 gagné(s) sur 16 | 7 sur 16 | confirmé | tranches sur la colonne Délai de réponse (h) ; valeurs présentes : 1h×7, 2h×8, 4h×12, 6h×4, 24h×5, 30h×9, 48h×7, 72h×8 |
| Délai | Délai de réponse > 48 h | 2 gagné(s) sur 8 | 2 sur 8 | confirmé | tranches sur la colonne Délai de réponse (h) ; valeurs présentes : 1h×7, 2h×8, 4h×12, 6h×4, 24h×5, 30h×9, 48h×7, 72h×8 |
| Marge | Marge ≥ 35 % | 9 gagnés sur 12 | 9 sur 12 | confirmé | filtre « Marge % » ≥ 0,35 |
| Marge | Marge 20–25 % | 3 gagnés sur 13 | 3 sur 13 (bornes [20 ; 25[) ; 3 sur 13 (bornes [20 ; 25]) | confirmé | filtre sur « Marge % » ; résultat identique quelle que soit la borne |
| Seuils | Devis > 5 000 € HT | 1 gagné sur 7 | 1 sur 7 (montants : 6 138 €, 10 418 €, 11 540 €, 8 216 €, 7 048 €, 5 463 €, 6 033 €) | confirmé | filtre Montant HT > 5000 |
| Seuils | Validation Marc (marge < 15 % ou > 5 000 €) | 10 devis sur 60 | 10 devis (3 sous 15 % de marge + 7 au-dessus de 5 000 €, recoupement : 0 ; aucun sous 10 % : 0) | confirmé | union des deux filtres |
| Clients | Clients « même marque » : devis gagnés | 3 gagnés sur 11 | 3 sur 11 (clients : Charpentes Lambert, Serrurerie Petit, Toitures Perrin) | confirmé | clients dont « Notes commerciales » contient « même marque », puis join Historique.ID client |
| Clients | Charpentes Lambert : fournisseur des 4 devis | QUINCAPRO 3 fois sur 4 | {'FIXALP': 1, 'QUINCAPRO': 3} | confirmé | join Historique.Réf SAP → Catalogue.Fournisseur (aucune réf d'historique absente du catalogue : 0 manquante) |
| Clients | « La marque voulue n'est écrite nulle part » | oui | la fiche client dit seulement « Demande toujours la même marque » (3 clients) ; aucune colonne de marque | confirmé | lecture de la colonne Notes commerciales |
| Catalogue | Références | 426 | 426 lignes, 426 Réf SAP uniques | confirmé | len |
| Catalogue | Produits distincts | ≈ 217 | 224 (clé = sous-famille + norme + Ø + longueur + matière + finition, + libellé normalisé pour Divers/Mastics/Mousses/Disques, qui n'ont aucun attribut). 217 est exactement ce qu'on obtient si on ignore le libellé pour ces familles (217 avec la clé tronquée) : les 7 produits « Divers » (charnière, paumelle, cylindre, cadenas, serrure, équerre, collier) tombent en 1 et les 2 mastics en 1, soit −7 (hypothèse expliquant l'écart, reproduite par le calcul). Avec le conditionnement dans la clé : 248. | faux : 224 | regroupement par attributs structurés (pas par libellé) |
| Catalogue | « La plupart chez 2–3 fournisseurs » | oui | 1 fournisseur : 53 produits ; 2 : 140 ; 3 : 31 → 171/224 chez ≥ 2 | confirmé | nombre de fournisseurs par produit distinct |
| Catalogue | Écart de prix entre fournisseurs — médiane | ~ 1 % | 7,0 % (prix par pièce, (max−min)/min, 171 produits multi-fournisseurs, dont 55 à écart nul ; médiane des seuls écarts non nuls : 11,2 % ; par conditionnement : 8,2 %) | **faux : valeur réelle ci-contre** | prix d'achat ÷ conditionnement ; autres définitions testées ((max−min)/moyenne, paires, même conditionnement) : médiane 4,8 à 7,0 % — aucune n'approche 1 % |
| Catalogue | Écart de prix entre fournisseurs — maximum | ~ 17 % | 24,6 % (138,9 % par conditionnement car 24 produits n'ont pas le même conditionnement chez tous les fournisseurs, ex. boîte de 100 vs 200) | **faux : valeur réelle ci-contre** | idem ; 17 % coïncide avec le max de la seule famille « Divers » (17,3 %) ; le max du catalogue est dans les vis métaux |
| Catalogue | (Complément) écart par famille | — | Vis métaux : médiane 11,6 % / max 24,6 %; Écrous : médiane 0,0 % / max 0,0 %; Rondelles : médiane 0,0 % / max 0,0 %; Tiges filetées : médiane 0,0 % / max 0,0 %; Chevilles nylon : médiane 0,0 % / max 0,0 %; Scellement chimique : médiane 7,3 % / max 11,2 %; Vis bois : médiane 0,0 % / max 0,0 %; Vis bardage autoforeuses : médiane 0,0 % / max 0,0 %; Forets métal : médiane 6,2 % / max 15,3 %; Forets béton : médiane 0,9 % / max 11,6 %; Disques : médiane 1,7 % / max 1,7 %; Mastics : médiane 4,9 % / max 8,0 %; Mousses : médiane 2,8 % / max 2,8 %; Divers : médiane 12,9 % / max 17,3 % | confirmé | écarts nuls pour écrous, rondelles, tiges, vis bois ; vis métaux = presque toute la dispersion |
| Catalogue | Références à stock 0 | 94 | 94 | confirmé | Stock Acme == 0 |
| Catalogue | (Complément) produits à conditionnement différent selon le fournisseur | (non cité) | 24 produits (100 vs 200 …) : comparer le prix PAR PIÈCE, pas par boîte | confirmé | piège pour le matcher et le choix fournisseur |
| DEM-01 | CHC M8x30 A2 = SAP-101001 seule | SAP-101001 | ['SAP-101001'] | confirmé | filtre DIN 912 / Ø8 / L30 / Inox A2 : SAP-101001 (QUINCA, cond 100, 272.14 €, stock 150, 10 j) |
| DEM-01 | 20 bt × 272,14 € PA = 5 443 € | 5 443 € | 5 443 € (= 5442.80 €) au PA ; > 5 000 € HT même à marge nulle, donc validation Marc quel que soit le prix | confirmé | 20 × 272,14 |
| DEM-01 | Écrou hexagonal ou nylstop non précisé | ambigu | « écrous M8 inox » : 4 références (934 hexagonal ×2, 985 nylstop ×2) | confirmé | filtre Écrous / Ø8 / A2 |
| DEM-02 | SAP-101845 = QUINCAPRO 5,5x25 | SAP-101845 | VIS AUTOPERCEUSE TH 5.5X25 RONDELLE ETANCH. / QUINCAPRO / PA 5.65 € | confirmé | lecture de la ligne. Réserve : « vis bardage » → 10 autoforeuses au catalogue, 5.5x25 est le choix de la note, pas imposé par le message |
| DEM-02 | 3 devis à 7,67–7,77 €, le dernier perdu | 3 devis, 7,67–7,77, dernier perdu | 3 devis Charpentes Lambert sur SAP-101845 : 2026-09-13 7.7 € Perdu, 2026-10-02 7.77 € Gagné, 2026-10-21 7.67 € Perdu; un 4e devis sur la même réf. pour Métallerie Dupuis à 6,60 € (perdu). Le seul gagné est le 2e (7,77 €). | confirmé | filtre Historique par client + réf |
| DEM-03 | Béton fissuré → vinylester ETA option 1 | vinylester ETA option 1 | seules les 3 réfs vinylester portent « ETA option 1 » (SAP-101741, SAP-101750, SAP-101753) ; polyester : « ETA ». Réserve : « option 1 = béton fissuré » est un savoir métier, pas une donnée du fichier. | confirmé | filtre Scellement chimique |
| DEM-03 | 60 × 20 cm = 12 m de tige M12 | 12 m | 60 × 0,20 m = 12 m ; tiges au catalogue en 1 000 et 2 000 mm : 12 tiges de 1 m (ou 6 de 2 m), coupe à faire, perte non chiffrée | confirmé | arithmétique + catalogue Tiges M12 : SAP-101594 L1000, SAP-101603 L1000, SAP-101606 L2000, SAP-101615 L2000 |
| DEM-04 | Client inconnu, pas de vis placo au catalogue | inconnu / pas de vis placo | aucun client « Vénissieux » ; libellés contenant placo/plâtre/rail/BA13/TTPC/cloison : 0 ; vis hors métaux/bois/bardage : 0. Chevilles nylon présentes (8 réfs, 4 produits). | confirmé | recherche textuelle normalisée. Réserve : le message ne donne aucun nom → « inconnu » est une inférence (numéro, pas de raison sociale) |
| DEM-05 | SAP-100271, bt de 50 → 4 bt, stock 40, délai 2 j | SAP-100271 ; 4 bt ; stock 40 ; 2 j | SAP-100271 (FIXALP, cond 50, 264.97 €, stock 40, 2 j) → 200/50 = 4 boîtes | confirmé | filtre DIN 933 / Ø10 / L40 / A2 |
| DEM-06 | Cylindres et cadenas tous à stock 0 | tous à 0 | cylindres : [('SAP-102044', 0), ('SAP-102050', 0)] ; cadenas : [('SAP-102058', 0), ('SAP-102063', 0)] | confirmé | filtre libellé |
| DEM-06 | Colliers : taille non précisée, 25 en stock pour 40 | 25 pour 40 | SAP-102081 (FIXALP, cond 1, 0.46 €, stock 0, 15 j), SAP-102089 (QUINCA, cond 1, 0.43 €, stock 25, 5 j). Une seule taille existe au catalogue (20-32) : « taille non précisée » est vrai côté message mais le choix est unique côté catalogue ; stock total 25 < 40 demandés. | confirmé | filtre libellé |
| DEM-06 | « Dans le cadre de notre marché » sans prix de marché dans les données | aucun prix de marché | aucune colonne/ligne de prix de marché dans Règles commerciales, Clients ou Historique ; règle de validité : 60 j pour collectivités (Segment Mairie = Collectivité) | confirmé | lecture des 7 onglets |
| DEM-07 | Disques : 12 en stock ou rupture | 12 ou rupture | SAP-101994 (BOULON, cond 25, 22.32 €, stock 12, 15 j), SAP-101997 (QUINCA, cond 25, 22.71 €, stock 0, 10 j) | confirmé | filtre Disques |
| DEM-07 | Client à 0 gagné sur 3 | 0/3 | Maintenance Indus Bonnet : 0 gagné sur 3 ({'Perdu': 2, 'Sans réponse': 1}) | confirmé | filtre Historique ID client = CLI-017 |
| DEM-07 | Quantité de disques absente | absente | « + disques inox 125 » sans quantité (forets : 2 boîtes chaque, ø6 et ø8 : SAP-101899, SAP-101905, SAP-101910, SAP-101914) | confirmé | lecture du message |
| DEM-07 | −20 % ferait passer sous 15 % | sous 15 % | dépend de la base : à PV = PA×1,3 (règle écrite), PV×0,8 = PA×1,04 → marge 3,8 % sur PV = SOUS LE PLANCHER de 10 % ; à PV = PA/0,7 (marge 30 % sur PV), PV×0,8 → marge 12,5 % (sous 15 %, au-dessus de 10 %). Dans les deux cas < 15 % : validation Marc ; hypothèse : le −20 % s'applique à NOTRE prix | confirmé | arithmétique. « confirmé » pour < 15 % ; la note ne dit pas que, dans la lecture « PA+30 % », c'est aussi sous le plancher |
| DEM-08 | Vis bois du catalogue toutes zinguées | zinguées | 12/12 refs « Zingué blanc » ; aucune inox ; aucune vis terrasse spécifique | confirmé | filtre Vis bois. « Zingué = pas pour une terrasse » est un savoir métier, pas une donnée |
| DEM-09 | Aucun devis d'autoforeuses pour Bardage Concept | aucun | Bardage Concept : 2 devis (['SAP-101002', 'SAP-101726']), autoforeuses : 0 ; ni mastic MS polymère : 0 | confirmé | filtre ID client = CLI-014 + sous-famille du catalogue |
| DEM-09 | Client de COM-01 qui écrit à COM-04 | COM-01 → COM-04 | commercial attitré COM-01 ; canal de la demande : « Email direct — Julie Fontaine (COM-04) » | confirmé | onglet Clients vs onglet Demandes entrantes |
| DEM-10 | M12x60 8.8 chez QUINCAPRO seulement | QUINCAPRO seul | SAP-100403 (QUINCA, cond 50, 182.75 €, stock 600, 15 j) | confirmé | filtre DIN 933 / Ø12 / L60 / 8.8 |
| DEM-10 | Matière non précisée | non précisée | « vis tête hexa M12 x 60 et M12 x 80, écrous et rondelles assortis » : 8.8 zingué ou A2 ? (M12x60 : 1 réf 8.8 + 3 réfs A2 ; M12x80 : 3 réfs 8.8 + 1 A2) | confirmé | lecture du message + catalogue |
