// Chargement des JSON exportés (étape 1) et index du catalogue.
import { readFileSync } from 'node:fs';
import { fold, tokens } from './text.ts';
import type { CatRow, Client, Demande, HistLine } from './types.ts';

const dataDir = new URL('../data/', import.meta.url);

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(name, dataDir), 'utf8')) as T;
}

// Sous-familles dont le libellé est la seule description du produit (aucun attribut structuré).
export const UNSTRUCTURED_SF = new Set(['Divers', 'Mastics', 'Mousses', 'Disques']);

/** Deux références sont équivalentes (même produit, fournisseurs différents) si cette clé est égale. */
export function canonicalKey(r: CatRow): string {
  return [
    r.sf, r.norme, r.d ?? '', r.l ?? '', r.matiere, r.finition,
    UNSTRUCTURED_SF.has(r.sf) ? fold(r.libelle) : '',
  ].join('|');
}

export interface Catalogue {
  rows: CatRow[];
  byRef: Map<string, CatRow>;
  /** clé canonique -> références équivalentes */
  groups: Map<string, CatRow[]>;
  /** jetons des libellés des familles sans attribut : sert à ne retenir que les mots utiles d'une demande */
  vocab: Set<string>;
}

type Raw = Record<string, string | number | null>;

export function loadCatalogue(): Catalogue {
  const raw = readJson<Raw[]>('catalogue.json');
  const dash = (v: unknown) => (v === '-' || v == null ? '' : String(v));
  const rows: CatRow[] = raw.map((r) => ({
    ref: String(r['Réf SAP']),
    fournisseur: String(r['Fournisseur']),
    refFournisseur: String(r['Réf fournisseur']),
    libelle: String(r['Libellé']),
    famille: String(r['Famille']),
    sf: String(r['Sous-famille']),
    d: r['Ø (mm)'] == null ? null : Number(r['Ø (mm)']),
    l: r['Longueur (mm)'] == null ? null : Number(r['Longueur (mm)']),
    matiere: dash(r['Matière']),
    finition: dash(r['Finition']),
    norme: dash(r['Norme']),
    cond: Number(r['Conditionnement']),
    pa: Number(r['Prix achat HT (€)']),
    stock: Number(r['Stock Acme']),
    delai: Number(r['Délai fournisseur (j)']),
  }));
  const byRef = new Map(rows.map((r) => [r.ref, r]));
  const groups = new Map<string, CatRow[]>();
  const vocab = new Set<string>();
  for (const r of rows) {
    const k = canonicalKey(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
    if (UNSTRUCTURED_SF.has(r.sf)) for (const t of tokens(r.libelle)) vocab.add(t);
  }
  return { rows, byRef, groups, vocab };
}

export function loadClients(): Client[] {
  return readJson<Raw[]>('clients.json').map((r) => ({
    id: String(r['ID client']),
    nom: String(r['Raison sociale']),
    segment: String(r['Segment']),
    commercial: String(r['Commercial attitré']),
    notes: String(r['Notes commerciales'] ?? ''),
  }));
}

export function loadHistory(): HistLine[] {
  return readJson<Raw[]>('historique_devis.json').map((r) => ({
    devis: String(r['N° devis']),
    date: String(r['Date']),
    clientId: String(r['ID client']),
    ref: String(r['Réf SAP']),
    statut: String(r['Statut']),
    pv: Number(r['PV unitaire HT (€)']),
  }));
}

export function loadDemandes(): Demande[] {
  return readJson<Raw[]>('demandes_entrantes.json').map((r) => ({
    id: String(r['ID']),
    canal: String(r['Canal de réception']),
    expediteur: String(r['Expéditeur']),
    recue: String(r['Reçue le']),
    message: String(r['Message brut (tel que reçu)']),
    pj: String(r['Pièce jointe'] ?? ''),
  }));
}

export interface Env {
  cat: Catalogue;
  clients: Client[];
  history: HistLine[];
}

export function loadEnv(): Env {
  return { cat: loadCatalogue(), clients: loadClients(), history: loadHistory() };
}

/** Le client est reconnu si sa raison sociale (sans parenthèse) figure dans l'expéditeur. */
export function resolveClient(expediteur: string, clients: Client[]): Client | null {
  const hay = fold(expediteur);
  for (const c of clients) {
    const name = fold(c.nom.replace(/\s*\([^)]*\)/g, ''));
    if (name && hay.includes(name)) return c;
  }
  return null;
}
