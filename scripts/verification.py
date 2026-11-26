"""Recalcule sur les lignes brutes (data/*.json) les chiffres de la note
« Analyse des données » et écrit data/VERIFICATION.md.
Usage : python3 -I scripts/verification.py   (depuis la racine du projet)
Lecture seule sur les JSON ; stdlib uniquement.
"""
import json, collections, statistics as st, unicodedata, re, itertools

D = "data/"
H = json.load(open(D + "historique_devis.json"))
K = json.load(open(D + "catalogue.json"))
CL = {c["ID client"]: c for c in json.load(open(D + "clients.json"))}
KR = {k["Réf SAP"]: k for k in K}
won = lambda h: h["Statut"] == "Gagné"
pct = lambda x, n=1: f"{x*100:.{n}f} %".replace(".", ",")
eur = lambda x: f"{x:,.0f} €".replace(",", " ")

def norm(s):
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip()

rows = []   # (section, chiffre, note dit, réel, verdict, méthode)
def add(section, chiffre, note, reel, ok, methode):
    rows.append((section, chiffre, note, reel, "confirmé" if ok is True else ("confirmé avec réserve" if ok == "~" else "faux"), methode))

# ---------- HISTORIQUE ----------
c = collections.Counter(h["Statut"] for h in H)
add("Historique", "Nombre de devis", "60, 1 ligne par devis", f"{len(H)} lignes, {len({h['N° devis'] for h in H})} N° distincts", len(H) == 60 == len({h['N° devis'] for h in H}), "len(lignes) et N° devis uniques")
add("Historique", "Période", "02/09 → 20/11/2026", f"{min(h['Date'] for h in H)} → {max(h['Date'] for h in H)}", min(h['Date'] for h in H) == "2026-09-02" and max(h['Date'] for h in H) == "2026-11-20", "min/max de la colonne Date")
add("Historique", "Gagnés / perdus / sans réponse", "27 / 22 / 11", f"{c['Gagné']} / {c['Perdu']} / {c['Sans réponse']}", (c['Gagné'], c['Perdu'], c['Sans réponse']) == (27, 22, 11), "comptage de la colonne Statut")
m = sum(h["Marge %"] for h in H) / len(H)
mw = sum((h["PV unitaire HT (€)"] - h["PA unitaire HT (€)"]) * h["Qté (cond.)"] for h in H) / sum(h["Montant HT (€)"] for h in H)
add("Historique", "Marge moyenne", "27,6 %", f"{pct(m)} (moyenne simple des 60 lignes) ; {pct(mw)} pondérée par le montant", round(m * 100, 1) == 27.6, "moyenne de la colonne « Marge % » ; pondérée = Σ(PV−PA)×qté / Σ montant")
sv = sum(1 for h in H if abs((h["PV unitaire HT (€)"] - h["PA unitaire HT (€)"]) / h["PV unitaire HT (€)"] - h["Marge %"]) < 1e-3)
sa = sum(1 for h in H if abs((h["PV unitaire HT (€)"] - h["PA unitaire HT (€)"]) / h["PA unitaire HT (€)"] - h["Marge %"]) < 1e-3)
add("Historique", "Base de calcul de la « Marge % »", "prix de VENTE, 60/60 lignes", f"(PV−PA)/PV vaut « Marge % » sur {sv}/60 lignes ; (PV−PA)/PA sur {sa}/60", sv == 60 and sa == 0, "recalcul des deux formules à 1e-3 près")
add("Historique", "PA+30 % en marge sur PV", "23 %", pct(0.3 / 1.3), abs(0.3 / 1.3 - 0.23) < 0.005, "0,30/1,30 = 23,08 % (arithmétique)")
mk = sum(1 for h in H if abs(h["Qté (cond.)"] * h["PV unitaire HT (€)"] - h["Montant HT (€)"]) < 0.01)
add("Historique", "Montant HT = qté × PV unitaire (donnée utile au prototype)", "(non cité)", f"{mk}/60 lignes", mk == 60, "recalcul")

# canal
by = collections.defaultdict(list)
for h in H: by[h["Canal d'arrivée"]].append(h)
tot = sum(h["Montant HT (€)"] for h in H)
exp = {"WhatsApp commercial": (1, 14), "SMS commercial": (8, 14), "Téléphone": (8, 13), "Email direct commercial": (4, 7), "Email contact@": (6, 12)}
for ch, (g, n) in exp.items():
    l = by[ch]
    add("Canal", ch, f"{g} gagné(s) sur {n}", f"{sum(map(won, l))} gagné(s) sur {len(l)}", (sum(map(won, l)), len(l)) == (g, n), "comptage Statut par « Canal d'arrivée »")
wa = sum(h["Montant HT (€)"] for h in by["WhatsApp commercial"])
add("Canal", "WhatsApp : part du montant chiffré", "42 % (47 k€ sur 112 k€)", f"{pct(wa/tot)} ({eur(wa)} sur {eur(tot)})", abs(wa / tot - 0.42) < 0.005 and round(wa / 1000) == 47 and round(tot / 1000) == 112, "Σ Montant HT du canal / Σ Montant HT total (toutes issues confondues)")
add("Canal", "WhatsApp + SMS « perso »", "28 devis sur 60", f"{len(by['WhatsApp commercial'])+len(by['SMS commercial'])} devis", len(by['WhatsApp commercial']) + len(by['SMS commercial']) == 28, "14 + 14. Réserve : « perso » est une inférence (onglet Commerciaux : « WhatsApp perso »), le champ Canal dit seulement « commercial »")

# délais
def bk(d): return "≤ 1 h" if d <= 1 else "2–4 h" if d <= 4 else "5–24 h" if d <= 24 else "25–48 h" if d <= 48 else "> 48 h"
bb = collections.defaultdict(lambda: [0, 0])
for h in H:
    b = bk(h["Délai de réponse (h)"]); bb[b][0] += 1; bb[b][1] += won(h)
for b, (g, n) in {"≤ 1 h": (2, 7), "2–4 h": (10, 20), "5–24 h": (6, 9), "25–48 h": (7, 16), "> 48 h": (2, 8)}.items():
    add("Délai", f"Délai de réponse {b}", f"{g} gagné(s) sur {n}", f"{bb[b][1]} sur {bb[b][0]}", tuple(bb[b][::-1]) == (g, n), "tranches sur la colonne Délai de réponse (h) ; valeurs présentes : " + ", ".join(f"{k}h×{v}" for k, v in sorted(collections.Counter(h['Délai de réponse (h)'] for h in H).items())))

# marge
hi = [h for h in H if h["Marge %"] >= 0.35]
mid = [h for h in H if 0.20 <= h["Marge %"] < 0.25]
mid2 = [h for h in H if 0.20 <= h["Marge %"] <= 0.25]
add("Marge", "Marge ≥ 35 %", "9 gagnés sur 12", f"{sum(map(won, hi))} sur {len(hi)}", (sum(map(won, hi)), len(hi)) == (9, 12), "filtre « Marge % » ≥ 0,35")
add("Marge", "Marge 20–25 %", "3 gagnés sur 13", f"{sum(map(won, mid))} sur {len(mid)} (bornes [20 ; 25[) ; {sum(map(won, mid2))} sur {len(mid2)} (bornes [20 ; 25])", (sum(map(won, mid)), len(mid)) == (3, 13) == (sum(map(won, mid2)), len(mid2)), "filtre sur « Marge % » ; résultat identique quelle que soit la borne")
big = [h for h in H if h["Montant HT (€)"] > 5000]
add("Seuils", "Devis > 5 000 € HT", "1 gagné sur 7", f"{sum(map(won, big))} sur {len(big)} (montants : {', '.join(eur(h['Montant HT (€)']) for h in big)})", (sum(map(won, big)), len(big)) == (1, 7), "filtre Montant HT > 5000")
mv = [h for h in H if h["Marge %"] < 0.15 or h["Montant HT (€)"] > 5000]
add("Seuils", "Validation Marc (marge < 15 % ou > 5 000 €)", "10 devis sur 60", f"{len(mv)} devis ({sum(1 for h in H if h['Marge %']<0.15)} sous 15 % de marge + {len(big)} au-dessus de 5 000 €, recoupement : {sum(1 for h in H if h['Marge %']<0.15 and h['Montant HT (€)']>5000)} ; aucun sous 10 % : {sum(1 for h in H if h['Marge %']<0.10)})", len(mv) == 10, "union des deux filtres")

# marque
mq = [i for i, x in CL.items() if "même marque" in x["Notes commerciales"]]
lm = [h for h in H if h["ID client"] in mq]
add("Clients", "Clients « même marque » : devis gagnés", "3 gagnés sur 11", f"{sum(map(won, lm))} sur {len(lm)} (clients : {', '.join(CL[i]['Raison sociale'] for i in mq)})", (sum(map(won, lm)), len(lm)) == (3, 11), "clients dont « Notes commerciales » contient « même marque », puis join Historique.ID client")
l6 = [h for h in H if h["ID client"] == "CLI-006"]
fc = collections.Counter(KR[h["Réf SAP"]]["Fournisseur"] for h in l6)
add("Clients", "Charpentes Lambert : fournisseur des 4 devis", "QUINCAPRO 3 fois sur 4", f"{dict(fc)}", fc["QUINCAPRO"] == 3 and len(l6) == 4, "join Historique.Réf SAP → Catalogue.Fournisseur (aucune réf d'historique absente du catalogue : " + str(sum(1 for h in H if h['Réf SAP'] not in KR)) + " manquante)")
add("Clients", "« La marque voulue n'est écrite nulle part »", "oui", "la fiche client dit seulement « Demande toujours la même marque » (3 clients) ; aucune colonne de marque", all("marque" in CL[i]["Notes commerciales"] and "FIXALP" not in CL[i]["Notes commerciales"] for i in mq), "lecture de la colonne Notes commerciales")

# ---------- CATALOGUE ----------
def key(k):
    return (k["Sous-famille"], k["Norme"], k["Ø (mm)"], k["Longueur (mm)"], k["Matière"], k["Finition"], norm(k["Libellé"]) if k["Sous-famille"] in ("Divers", "Mastics", "Mousses", "Disques") else "")
g = collections.defaultdict(list)
for k in K: g[key(k)].append(k)
lossy = len({key(k)[:5] for k in K})
add("Catalogue", "Références", "426", f"{len(K)} lignes, {len({k['Réf SAP'] for k in K})} Réf SAP uniques", len(K) == 426, "len")
add("Catalogue", "Produits distincts", "≈ 217", f"{len(g)} (clé = sous-famille + norme + Ø + longueur + matière + finition, + libellé normalisé pour Divers/Mastics/Mousses/Disques, qui n'ont aucun attribut). 217 est exactement ce qu'on obtient si on ignore le libellé pour ces familles ({lossy} avec la clé tronquée) : les 7 produits « Divers » (charnière, paumelle, cylindre, cadenas, serrure, équerre, collier) tombent en 1 et les 2 mastics en 1, soit −7 (hypothèse expliquant l'écart, reproduite par le calcul). Avec le conditionnement dans la clé : {len({key(k)+(k['Conditionnement'],) for k in K})}.", len(g) == 217 or lossy == 217 and "~", "regroupement par attributs structurés (pas par libellé)")
if rows[-1][4] == "confirmé avec réserve":
    rows[-1] = rows[-1][:4] + ("faux : 224", rows[-1][5])
cnt = collections.Counter(len({k["Fournisseur"] for k in v}) for v in g.values())
add("Catalogue", "« La plupart chez 2–3 fournisseurs »", "oui", f"1 fournisseur : {cnt[1]} produits ; 2 : {cnt[2]} ; 3 : {cnt[3]} → {cnt[2]+cnt[3]}/{len(g)} chez ≥ 2", cnt[2] + cnt[3] > cnt[1], "nombre de fournisseurs par produit distinct")
pp = lambda k: k["Prix achat HT (€)"] / k["Conditionnement"]
sp = []; spc = []
for v in g.values():
    if len(v) > 1:
        ps = [pp(k) for k in v]; sp.append((max(ps) - min(ps)) / min(ps))
        pc = [k["Prix achat HT (€)"] for k in v]; spc.append((max(pc) - min(pc)) / min(pc))
nz = [x for x in sp if x > 0]
add("Catalogue", "Écart de prix entre fournisseurs — médiane", "~ 1 %", f"{pct(st.median(sp))} (prix par pièce, (max−min)/min, {len(sp)} produits multi-fournisseurs, dont {len(sp)-len(nz)} à écart nul ; médiane des seuls écarts non nuls : {pct(st.median(nz))} ; par conditionnement : {pct(st.median(spc))})", abs(st.median(sp) - 0.01) < 0.01, "prix d'achat ÷ conditionnement ; autres définitions testées ((max−min)/moyenne, paires, même conditionnement) : médiane 4,8 à 7,0 % — aucune n'approche 1 %")
add("Catalogue", "Écart de prix entre fournisseurs — maximum", "~ 17 %", f"{pct(max(sp))} ({pct(max(spc))} par conditionnement car 24 produits n'ont pas le même conditionnement chez tous les fournisseurs, ex. boîte de 100 vs 200)", abs(max(sp) - 0.17) < 0.01, "idem ; 17 % coïncide avec le max de la seule famille « Divers » (17,3 %) ; le max du catalogue est dans les vis métaux")
fam = collections.defaultdict(list)
for kk, v in g.items():
    if len(v) > 1: fam[kk[0]].append((max(map(pp, v)) - min(map(pp, v))) / min(map(pp, v)))
add("Catalogue", "(Complément) écart par famille", "—", "; ".join(f"{f} : médiane {pct(st.median(x))} / max {pct(max(x))}" for f, x in fam.items()), True, "écarts nuls pour écrous, rondelles, tiges, vis bois ; vis métaux = presque toute la dispersion")
z = sum(1 for k in K if k["Stock Acme"] == 0)
add("Catalogue", "Références à stock 0", "94", str(z), z == 94, "Stock Acme == 0")
packs = sum(1 for v in g.values() if len({k["Conditionnement"] for k in v}) > 1)
add("Catalogue", "(Complément) produits à conditionnement différent selon le fournisseur", "(non cité)", f"{packs} produits (100 vs 200 …) : comparer le prix PAR PIÈCE, pas par boîte", True, "piège pour le matcher et le choix fournisseur")

# ---------- DEMANDES ----------
sel = lambda f: [k for k in K if f(k)]
def refs(l): return ", ".join(f"{k['Réf SAP']} ({k['Fournisseur'][:6]}, cond {k['Conditionnement']}, {k['Prix achat HT (€)']} €, stock {k['Stock Acme']}, {k['Délai fournisseur (j)']} j)" for k in l)
# DEM-01
r = sel(lambda k: k["Norme"] == "DIN 912" and k["Ø (mm)"] == 8 and k["Longueur (mm)"] == 30 and k["Matière"] == "Inox A2")
pa = 20 * r[0]["Prix achat HT (€)"]
add("DEM-01", "CHC M8x30 A2 = SAP-101001 seule", "SAP-101001", f"{[k['Réf SAP'] for k in r]}", [k["Réf SAP"] for k in r] == ["SAP-101001"], "filtre DIN 912 / Ø8 / L30 / Inox A2 : " + refs(r))
add("DEM-01", "20 bt × 272,14 € PA = 5 443 €", "5 443 €", f"{eur(pa)} (= {pa:.2f} €) au PA ; > 5 000 € HT même à marge nulle, donc validation Marc quel que soit le prix", abs(pa - 5443) < 1 and pa > 5000, "20 × 272,14")
e = sel(lambda k: k["Sous-famille"] == "Écrous" and k["Ø (mm)"] == 8 and k["Matière"] == "Inox A2")
add("DEM-01", "Écrou hexagonal ou nylstop non précisé", "ambigu", f"« écrous M8 inox » : {len(e)} références (934 hexagonal ×{sum(1 for k in e if k['Norme']=='DIN 934')}, 985 nylstop ×{sum(1 for k in e if k['Norme']=='DIN 985')})", len({k['Norme'] for k in e}) == 2, "filtre Écrous / Ø8 / A2")
# DEM-02
d2 = [h for h in H if h["Réf SAP"] == "SAP-101845" and h["ID client"] == "CLI-006"]
add("DEM-02", "SAP-101845 = QUINCAPRO 5,5x25", "SAP-101845", f"{KR['SAP-101845']['Libellé']} / {KR['SAP-101845']['Fournisseur']} / PA {KR['SAP-101845']['Prix achat HT (€)']} €", KR["SAP-101845"]["Fournisseur"] == "QUINCAPRO" and KR["SAP-101845"]["Ø (mm)"] == 5.5 and KR["SAP-101845"]["Longueur (mm)"] == 25, "lecture de la ligne. Réserve : « vis bardage » → 10 autoforeuses au catalogue, 5.5x25 est le choix de la note, pas imposé par le message")
add("DEM-02", "3 devis à 7,67–7,77 €, le dernier perdu", "3 devis, 7,67–7,77, dernier perdu", f"{len(d2)} devis Charpentes Lambert sur SAP-101845 : " + ", ".join(f"{h['Date']} {h['PV unitaire HT (€)']} € {h['Statut']}" for h in sorted(d2, key=lambda h: h['Date'])) + "; un 4e devis sur la même réf. pour Métallerie Dupuis à 6,60 € (perdu). Le seul gagné est le 2e (7,77 €).", len(d2) == 3 and all(7.67 <= h["PV unitaire HT (€)"] <= 7.77 for h in d2) and sorted(d2, key=lambda h: h['Date'])[-1]["Statut"] == "Perdu", "filtre Historique par client + réf")
# DEM-03
res = sel(lambda k: k["Sous-famille"] == "Scellement chimique")
add("DEM-03", "Béton fissuré → vinylester ETA option 1", "vinylester ETA option 1", "seules les 3 réfs vinylester portent « ETA option 1 » (" + ", ".join(k['Réf SAP'] for k in res if k['Norme'] == 'ETA option 1') + ") ; polyester : « ETA ». Réserve : « option 1 = béton fissuré » est un savoir métier, pas une donnée du fichier.", sorted(k["Matière"] for k in res if k["Norme"] == "ETA option 1") == ["Vinylester"] * 3, "filtre Scellement chimique")
add("DEM-03", "60 × 20 cm = 12 m de tige M12", "12 m", "60 × 0,20 m = 12 m ; tiges au catalogue en 1 000 et 2 000 mm : 12 tiges de 1 m (ou 6 de 2 m), coupe à faire, perte non chiffrée", 60 * 0.20 == 12, "arithmétique + catalogue Tiges M12 : " + ", ".join(f"{k['Réf SAP']} L{k['Longueur (mm)']}" for k in sel(lambda k: k['Sous-famille']=='Tiges filetées' and k['Ø (mm)']==12)))
# DEM-04
unk = not any("vénissieux" in norm(c["Raison sociale"]) or "venissieux" in norm(c["Raison sociale"]) for c in CL.values())
pl = sel(lambda k: re.search(r"placo|platre|plâtre|rail|ba ?13|ttpc|ttpf|cloison", norm(k["Libellé"])))
add("DEM-04", "Client inconnu, pas de vis placo au catalogue", "inconnu / pas de vis placo", f"aucun client « Vénissieux » ; libellés contenant placo/plâtre/rail/BA13/TTPC/cloison : {len(pl)} ; vis hors métaux/bois/bardage : {len(sel(lambda k: 'vis' in norm(k['Libellé']) and k['Sous-famille'] not in ('Vis métaux','Vis bois','Vis bardage autoforeuses')))}. Chevilles nylon présentes (8 réfs, 4 produits).", unk and not pl, "recherche textuelle normalisée. Réserve : le message ne donne aucun nom → « inconnu » est une inférence (numéro, pas de raison sociale)")
# DEM-05
r5 = sel(lambda k: k["Norme"] == "DIN 933" and k["Ø (mm)"] == 10 and k["Longueur (mm)"] == 40 and k["Matière"] == "Inox A2")
add("DEM-05", "SAP-100271, bt de 50 → 4 bt, stock 40, délai 2 j", "SAP-100271 ; 4 bt ; stock 40 ; 2 j", f"{refs(r5)} → 200/50 = 4 boîtes", [k["Réf SAP"] for k in r5] == ["SAP-100271"] and r5[0]["Conditionnement"] == 50 and r5[0]["Stock Acme"] == 40 and r5[0]["Délai fournisseur (j)"] == 2, "filtre DIN 933 / Ø10 / L40 / A2")
# DEM-06
cyl = sel(lambda k: "cylindre" in norm(k["Libellé"])); cad = sel(lambda k: "cadenas" in norm(k["Libellé"])); col = sel(lambda k: "collier" in norm(k["Libellé"]))
add("DEM-06", "Cylindres et cadenas tous à stock 0", "tous à 0", f"cylindres : {[(k['Réf SAP'], k['Stock Acme']) for k in cyl]} ; cadenas : {[(k['Réf SAP'], k['Stock Acme']) for k in cad]}", all(k["Stock Acme"] == 0 for k in cyl + cad) and len(cyl + cad) == 4, "filtre libellé")
add("DEM-06", "Colliers : taille non précisée, 25 en stock pour 40", "25 pour 40", f"{refs(col)}. Une seule taille existe au catalogue (20-32) : « taille non précisée » est vrai côté message mais le choix est unique côté catalogue ; stock total 25 < 40 demandés.", sum(k["Stock Acme"] for k in col) == 25, "filtre libellé")
add("DEM-06", "« Dans le cadre de notre marché » sans prix de marché dans les données", "aucun prix de marché", "aucune colonne/ligne de prix de marché dans Règles commerciales, Clients ou Historique ; règle de validité : 60 j pour collectivités (Segment Mairie = Collectivité)", CL["CLI-005"]["Segment"] == "Collectivité", "lecture des 7 onglets")
# DEM-07
fm = sel(lambda k: k["Sous-famille"] == "Forets métal" and k["Ø (mm)"] in (6, 8)); dq = sel(lambda k: k["Sous-famille"] == "Disques")
l17 = [h for h in H if h["ID client"] == "CLI-017"]
add("DEM-07", "Disques : 12 en stock ou rupture", "12 ou rupture", f"{refs(dq)}", sorted(k["Stock Acme"] for k in dq) == [0, 12], "filtre Disques")
add("DEM-07", "Client à 0 gagné sur 3", "0/3", f"Maintenance Indus Bonnet : {sum(map(won, l17))} gagné sur {len(l17)} ({dict(collections.Counter(h['Statut'] for h in l17))})", (sum(map(won, l17)), len(l17)) == (0, 3), "filtre Historique ID client = CLI-017")
add("DEM-07", "Quantité de disques absente", "absente", "« + disques inox 125 » sans quantité (forets : 2 boîtes chaque, ø6 et ø8 : " + ", ".join(k['Réf SAP'] for k in fm) + ")", True, "lecture du message")
add("DEM-07", "−20 % ferait passer sous 15 %", "sous 15 %", f"dépend de la base : à PV = PA×1,3 (règle écrite), PV×0,8 = PA×1,04 → marge {pct(1-1/1.04)} sur PV = SOUS LE PLANCHER de 10 % ; à PV = PA/0,7 (marge 30 % sur PV), PV×0,8 → marge {pct(1-0.7/0.8)} (sous 15 %, au-dessus de 10 %). Dans les deux cas < 15 % : validation Marc ; hypothèse : le −20 % s'applique à NOTRE prix", True, "arithmétique. « confirmé » pour < 15 % ; la note ne dit pas que, dans la lecture « PA+30 % », c'est aussi sous le plancher")
# DEM-08
vb = sel(lambda k: k["Sous-famille"] == "Vis bois")
add("DEM-08", "Vis bois du catalogue toutes zinguées", "zinguées", f"{sum(1 for k in vb if k['Finition']=='Zingué blanc')}/{len(vb)} refs « Zingué blanc » ; aucune inox ; aucune vis terrasse spécifique", all(k["Finition"] == "Zingué blanc" for k in vb), "filtre Vis bois. « Zingué = pas pour une terrasse » est un savoir métier, pas une donnée")
# DEM-09
l14 = [h for h in H if h["ID client"] == "CLI-014"]; aut = [h for h in l14 if KR[h["Réf SAP"]]["Sous-famille"] == "Vis bardage autoforeuses"]
add("DEM-09", "Aucun devis d'autoforeuses pour Bardage Concept", "aucun", f"Bardage Concept : {len(l14)} devis ({[h['Réf SAP'] for h in l14]}), autoforeuses : {len(aut)} ; ni mastic MS polymère : {sum(1 for h in l14 if KR[h['Réf SAP']]['Sous-famille']=='Mastics')}", len(aut) == 0, "filtre ID client = CLI-014 + sous-famille du catalogue")
add("DEM-09", "Client de COM-01 qui écrit à COM-04", "COM-01 → COM-04", f"commercial attitré {CL['CLI-014']['Commercial attitré']} ; canal de la demande : « Email direct — Julie Fontaine (COM-04) »", CL["CLI-014"]["Commercial attitré"] == "COM-01", "onglet Clients vs onglet Demandes entrantes")
# DEM-10
a = sel(lambda k: k["Norme"] == "DIN 933" and k["Ø (mm)"] == 12 and k["Longueur (mm)"] == 60 and k["Matière"] == "Acier 8.8")
add("DEM-10", "M12x60 8.8 chez QUINCAPRO seulement", "QUINCAPRO seul", refs(a), len(a) == 1 and a[0]["Fournisseur"] == "QUINCAPRO", "filtre DIN 933 / Ø12 / L60 / 8.8")
add("DEM-10", "Matière non précisée", "non précisée", "« vis tête hexa M12 x 60 et M12 x 80, écrous et rondelles assortis » : 8.8 zingué ou A2 ? (M12x60 : 1 réf 8.8 + 3 réfs A2 ; M12x80 : 3 réfs 8.8 + 1 A2)", True, "lecture du message + catalogue")

# ---------- ECRITURE ----------
out = ["# VERIFICATION — chiffres de la note « Analyse des données » recalculés sur les lignes brutes", "",
       "Source : `data/acme.xlsx` → `data/*.json` (`scripts/export_xlsx.py`). Recalcul : `python3 -I scripts/verification.py` (stdlib, lecture seule). La note n'est PAS corrigée ; les écarts sont listés ici.", ""]
bad = [r for r in rows if r[4].startswith("faux")]
nuance = [r for r in rows if r[4] == "confirmé avec réserve"]
out += [f"**{len(rows)} affirmations/contrôles : {sum(1 for r in rows if r[4]=='confirmé')} confirmées, {len(nuance)} confirmées avec réserve, {len(bad)} fausses.**", ""]
out += ["## Écarts", ""]
for r in bad: out.append(f"- **{r[1]}** — la note dit {r[2]} ; réel : {r[3]}")
out += ["", "## Détail", "", "| Section | Chiffre | Note | Réel (recalculé) | Verdict | Méthode |", "|---|---|---|---|---|---|"]
for s, ch, n, rl, v, me in rows:
    out.append("| " + " | ".join(x.replace("|", "\\|") for x in (s, ch, n, rl, v if v != "faux" else "**faux : valeur réelle ci-contre**", me)) + " |")
open(D + "VERIFICATION.md", "w").write("\n".join(out) + "\n")
print(len(rows), "lignes ;", len(bad), "faux ;", len(nuance), "réserves")
for r in bad: print("FAUX:", r[1], "|", r[2], "|", r[3][:200])
