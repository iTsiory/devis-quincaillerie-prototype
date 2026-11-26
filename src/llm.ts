// Adaptateur LLM OPTIONNEL, DÉSACTIVÉ PAR DÉFAUT. Le cœur (`npm start`, `npm run eval`, `npm test`) ne l'importe pas.
// Il ne lit aucune variable d'environnement, aucun fichier de secret et n'ouvre aucune connexion : l'appelant lui passe une
// fonction `complete(prompt) -> texte` qu'il fournit lui-même (SDK de son choix, clé gérée de son côté).
// Le modèle ne fait QUE l'extraction (texte -> lignes) ; correspondance, fournisseur et prix restent déterministes.
import type { Demande, Extraction, Flags, Kind, Mat, Spec } from './types.ts';
import { detectFlags } from './extract.ts';

export type Complete = (prompt: string) => Promise<string>;

const KINDS: Kind[] = ['chc', 'fhc', 'hexa', 'vis_bois', 'autoforeuse', 'ecrou', 'rondelle', 'tige', 'resine', 'mastic', 'cylindre', 'cadenas', 'collier', 'foret', 'disque', 'cheville', 'vis', 'vis_placo'];
const MATS: Mat[] = ['inox', 'acier88', 'acier', 'vinylester', 'polyester'];

export function buildPrompt(d: Demande): string {
  return [
    'Extrais les lignes produit de cette demande de devis. Réponds par un tableau JSON, rien d’autre.',
    `Chaque ligne : {"kind": ${KINDS.map((k) => `"${k}"`).join('|')}, "d": nombre|null, "l": nombre|null, "matiere": ${MATS.map((m) => `"${m}"`).join('|')}|null, "zingue": bool, "qty": nombre|null, "unit": "boite"|"piece"|null}.`,
    'N’invente RIEN : une information absente du texte vaut null.',
    `Demande : ${JSON.stringify(d.message)}`,
  ].join('\n');
}

/** Valide la réponse du modèle : toute valeur hors vocabulaire est rejetée (le modèle ne peut rien faire entrer d'inconnu). */
export function parseLlm(text: string, d: Demande): Extraction {
  const arr: unknown = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
  if (!Array.isArray(arr)) throw new Error('réponse non conforme : tableau attendu');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const specs: Spec[] = arr.map((x: Record<string, unknown>) => {
    if (!KINDS.includes(x.kind as Kind)) throw new Error(`kind inconnu : ${String(x.kind)}`);
    if (x.matiere != null && !MATS.includes(x.matiere as Mat)) throw new Error(`matière inconnue : ${String(x.matiere)}`);
    return {
      kind: x.kind as Kind, clause: '', source: 'texte', notes: ['extrait par modèle'],
      d: num(x.d), l: num(x.l), matiere: (x.matiere as Mat) ?? undefined, zingue: x.zingue === true,
      qty: num(x.qty), unit: x.unit === 'boite' || x.unit === 'piece' ? x.unit : undefined,
    };
  });
  const flags: Flags = detectFlags(d.message);
  return { specs, flags };
}

export async function extractWithLlm(d: Demande, complete: Complete): Promise<Extraction> {
  return parseLlm(await complete(buildPrompt(d)), d);
}
