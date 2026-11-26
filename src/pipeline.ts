// Pipeline : demande brute -> extraction -> correspondance -> fournisseur -> prix -> décision.
import { resolveClient } from './data.ts';
import type { Env } from './data.ts';
import { extract } from './extract.ts';
import { matchSpec } from './match.ts';
import type { Candidate, Finding } from './match.ts';
import { fold } from './text.ts';
import { needsMarc, price, RULES } from './pricing.ts';
import type { Price } from './pricing.ts';
import { chooseSupplier, nbCond } from './supplier.ts';
import type { CatRow, Client, Decision, Demande, Extraction, Label, Spec } from './types.ts';

export interface LineOut {
  spec: Spec;
  libelle: string;
  candidates: Candidate[];
  /** références du groupe d'équivalents (un seul groupe) ; vide si ambigu ou hors catalogue */
  group: string[];
  /** références candidates quand plusieurs produits restent possibles */
  ambiguous: string[];
  chosen: CatRow | null;
  supplierReason: string;
  qtyPieces: number | null;
  nbCond: number | null;
  price: Price | null;
  findings: Finding[];
  notes: string[];
}

export interface Analysis {
  demande: Demande;
  client: Client | null;
  lines: LineOut[];
  labels: Label[];
  findings: Finding[];
  decision: Decision;
  decisionReason: string;
  marc: boolean | null;
  marcReasons: string[];
  validiteJours: number;
  totalHt: number | null;
  extraction: Extraction;
}

const ROUTE_LABELS: Label[] = ['CLIENT', 'HORS_CATALOGUE', 'CONSEIL', 'ALIGNEMENT', 'PROCESS', 'PRIX_REFERENCE'];
const QUESTION_LABELS: Label[] = ['QUANTITE', 'MATIERE', 'DIMENSION', 'TYPE'];

function libelleOf(spec: Spec, rows: CatRow[]): string {
  if (rows.length) return rows[0].libelle;
  return [spec.kind, spec.d !== undefined ? `Ø${spec.d}` : '', spec.l !== undefined ? `L${spec.l}` : '', spec.matiere ?? ''].filter(Boolean).join(' ');
}

export function analyse(d: Demande, env: Env, extraction: Extraction = extract(d)): Analysis {
  const { flags } = extraction;
  const client = resolveClient(d.expediteur, env.clients);
  const history = client ? env.history.filter((h) => h.clientId === client.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const pastRows = (accept: (r: CatRow) => boolean) =>
    history.map((h) => env.cat.byRef.get(h.ref)).filter((r): r is CatRow => !!r && accept(r));
  const sameBrand = !!client && /meme marque/.test(fold(client.notes));

  const findings: Finding[] = [];
  const lines: LineOut[] = [];
  for (const spec of extraction.specs) {
    const m = matchSpec(spec, { cat: env.cat, flags, pastRows });
    const sp = m.spec;
    const lineFindings = [...m.findings];
    const line: LineOut = {
      spec: sp, libelle: '', candidates: m.candidates.slice(0, 8), group: [], ambiguous: [], chosen: null,
      supplierReason: '', qtyPieces: null, nbCond: null, price: null, findings: lineFindings, notes: [...m.notes],
    };
    // --- quantité : jamais devinée
    let qty = sp.qty;
    let unit = sp.unit;
    if (qty === undefined && sp.kind === 'tige' && flags.scellements && flags.cutMm) {
      qty = Math.ceil((flags.scellements * flags.cutMm) / 1000);
      unit = 'piece';
      line.notes.push(`${flags.scellements} scellements × ${flags.cutMm} mm = ${(flags.scellements * flags.cutMm) / 1000} m → ${qty} tiges de 1 m`);
      if (flags.cutApprox) lineFindings.push({ label: 'DIMENSION', detail: `longueur de scellement « à peu près » ${flags.cutMm} mm : à confirmer (elle fixe le nombre de tiges)` });
    }
    if (qty === undefined) {
      const why = sp.qtyAmbigue ?? (sp.qtyVague ? 'quantité vague (« beaucoup »)' : sp.qtyInconnue ? 'quantité inconnue du client' : 'aucune quantité dans la demande');
      lineFindings.push({ label: 'QUANTITE', detail: why });
    } else if (sp.approx) line.notes.push(`quantité approximative (« env. ${sp.qty} ») : à confirmer`);
    line.qtyPieces = qty ?? null;

    // --- fournisseur : seulement si le produit est identifié sans ambiguïté
    if (m.groups.length === 1) {
      const group = m.groups[0].map((c) => c.row);
      line.group = group.map((r) => r.ref);
      let brand: string | undefined;
      if (sameBrand) brand = pastRows((r) => r.sf === group[0].sf)[0]?.fournisseur ?? pastRows(() => true)[0]?.fournisseur;
      const pick = chooseSupplier(group, qty, unit, brand);
      line.chosen = pick.row;
      line.supplierReason = pick.reason;
      line.libelle = libelleOf(sp, group);
      if (qty !== undefined) {
        line.nbCond = nbCond(pick.row, qty, unit);
        line.price = price(pick.row.pa, line.nbCond, flags.urgent);
      }
    } else {
      line.ambiguous = m.candidates.map((c) => c.row.ref);
      // « 5 boîtes » = 5 conditionnements quelle que soit la référence retenue : l'information est connue, on la sort
      if (qty !== undefined && unit === 'boite') line.nbCond = qty;
      line.libelle = libelleOf(sp, []);
    }
    findings.push(...lineFindings);
    lines.push(line);
  }

  // --- constats de la demande entière
  if (!client) findings.push({ label: 'CLIENT', detail: `expéditeur « ${d.expediteur} » absent du fichier clients : création de compte et conditions de paiement à voir` });
  if (flags.alignement) findings.push({ label: 'ALIGNEMENT', detail: `alignement sur un concurrent${flags.alignement.pct ? ` (−${flags.alignement.pct} %)` : ''} : décision au cas par cas, jamais sous la marge plancher` });
  if (flags.conseil) findings.push({ label: 'CONSEIL', detail: 'le client demande un conseil technique' });
  if (flags.process) findings.push({ label: 'PROCESS', detail: 'question de procédure (bon de commande) : pas une demande de prix' });
  if (flags.prixRef === 'marche') findings.push({ label: 'PRIX_REFERENCE', detail: 'prix du marché du client : aucun prix de marché dans les données' });
  if (flags.prixRef === 'habituel') {
    const known = extraction.specs.some((s) => pastRows((r) => r.sf === (lines.find((l) => l.spec === s)?.chosen?.sf ?? '')).length > 0);
    if (!known) findings.push({ label: 'PRIX_REFERENCE', detail: '« même tarif que d’habitude » : aucun devis précédent de ce client dans ces familles' });
  }
  if (!lines.length) findings.push({ label: 'HORS_CATALOGUE', detail: 'aucune ligne produit reconnue dans la demande' });

  const labels = [...new Set(findings.map((f) => f.label))];
  const route = labels.filter((l) => ROUTE_LABELS.includes(l));
  const quest = labels.filter((l) => QUESTION_LABELS.includes(l));
  const decision: Decision = route.length ? 'ROUTAGE' : quest.length ? 'QUESTION' : 'DEVIS';
  const decisionReason =
    decision === 'ROUTAGE' ? `décision humaine : ${route.join(', ')}` : decision === 'QUESTION' ? `information manquante : ${quest.join(', ')}` : 'toutes les lignes sont identifiées, quantifiées et chiffrées';

  const allPriced = lines.length > 0 && lines.every((l) => l.price);
  const subtotal = allPriced ? Math.round(lines.reduce((s, l) => s + l.price!.total, 0) * 100) / 100 : null;
  let marc: boolean | null = null;
  let marcReasons: string[] = [];
  if (allPriced && !route.length) {
    const v = needsMarc(lines.map((l) => l.price!), subtotal!);
    marc = v.needed;
    marcReasons = v.reasons;
  }
  const collectivite = client?.segment === 'Collectivité';
  return {
    demande: d, client, lines, labels, findings, decision, decisionReason, marc, marcReasons,
    validiteJours: collectivite ? RULES.validiteCollectiviteJours : RULES.validiteJours,
    totalHt: decision === 'DEVIS' ? subtotal : null,
    extraction,
  };
}
