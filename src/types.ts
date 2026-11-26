// Types partagés. Aucun code exécutable ici (import type uniquement).

export type Kind =
  | 'chc' | 'fhc' | 'hexa' | 'vis_bois' | 'autoforeuse' | 'ecrou' | 'rondelle' | 'tige'
  | 'resine' | 'mastic' | 'cylindre' | 'cadenas' | 'collier' | 'foret' | 'disque' | 'cheville'
  | 'vis' | 'vis_placo';

export type Mat = 'inox' | 'acier88' | 'acier' | 'vinylester' | 'polyester';
export type Unit = 'boite' | 'piece';

/** Ce qu'on manque pour avancer. Une étiquette = une information qu'on ne doit pas inventer. */
export type Label =
  | 'QUANTITE' | 'MATIERE' | 'DIMENSION' | 'TYPE' | 'CLIENT' | 'PRIX_REFERENCE'
  | 'HORS_CATALOGUE' | 'CONSEIL' | 'ALIGNEMENT' | 'PROCESS' | 'MARQUE';

export type Decision = 'DEVIS' | 'QUESTION' | 'ROUTAGE';

/** Une demande telle que reçue (onglet « Demandes entrantes »). */
export interface Demande {
  id: string;
  canal: string;
  expediteur: string;
  recue: string;
  message: string;
  pj: string;
}

/** Une ligne demandée, extraite du texte. */
export interface Spec {
  kind: Kind;
  /** Extrait du texte (replié) dont la ligne est issue, sans la quantité. */
  clause: string;
  d?: number;
  l?: number;
  matiere?: Mat;
  zingue?: boolean;
  assorti?: boolean;
  nylstop?: boolean;
  qty?: number;
  unit?: Unit;
  approx?: boolean;
  qtyVague?: boolean;
  qtyInconnue?: boolean;
  /** Quantité globale donnée pour plusieurs lignes : on ne la répartit pas. */
  qtyAmbigue?: string;
  sameAsLast?: boolean;
  placo?: boolean;
  /** Provenance : 'texte' ou 'pj'. */
  source: 'texte' | 'pj';
  notes: string[];
}

export interface Flags {
  urgent: boolean;
  alignement: { pct?: number } | null;
  conseil: boolean;
  prixRef: 'marche' | 'habituel' | null;
  process: boolean;
  rappel: boolean;
  delaiDemande: boolean;
  sameAsLast: boolean;
  placo: boolean;
  terrasse: boolean;
  scellements?: number;
  cutMm?: number;
  cutApprox?: boolean;
  validiteDemandee?: number;
}

export interface Extraction {
  specs: Spec[];
  flags: Flags;
}

/** Extracteur injectable : par défaut des règles, remplaçable par un modèle (voir README). */
export type Extractor = (d: Demande) => Extraction;

export interface CatRow {
  ref: string;
  fournisseur: string;
  refFournisseur: string;
  libelle: string;
  famille: string;
  sf: string;
  d: number | null;
  l: number | null;
  matiere: string;
  finition: string;
  norme: string;
  cond: number;
  pa: number;
  stock: number;
  delai: number;
}

export interface Client {
  id: string;
  nom: string;
  segment: string;
  commercial: string;
  notes: string;
}

export interface HistLine {
  devis: string;
  date: string;
  clientId: string;
  ref: string;
  statut: string;
  pv: number;
}
