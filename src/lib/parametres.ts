import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { parametres } from "@/db/schema";

/**
 * Clés des visuels imprimés dans la zone de signature AEI des documents :
 *
 * - `cachet` : le tampon de l'entreprise, commun à tous les documents ;
 * - `signature_commerciale` : signature de la Direction commerciale, qui
 *   engage les offres (factures proforma) ;
 * - `signature_comptabilite` : signature de la Comptabilité, qui émet les
 *   factures définitives.
 *
 * Chaque service signe ainsi ses propres pièces : une proforma ne porte pas la
 * signature du comptable, ni une facture celle du commercial.
 */
export const CLES_VISUELS = ["cachet", "signature_commerciale", "signature_comptabilite"] as const;
export type CleVisuel = (typeof CLES_VISUELS)[number];

export type VisuelsSignature = Record<CleVisuel, string | null>;

export const LIBELLES_VISUELS: Record<CleVisuel, string> = {
  cachet: "cachet de l'entreprise",
  signature_commerciale: "signature de la Direction commerciale",
  signature_comptabilite: "signature de la Comptabilité",
};

/** Taille maximale d'une image importée (fichier d'origine). */
export const TAILLE_MAX_VISUEL_OCTETS = 600 * 1024;

/**
 * Seuls le PNG (idéal : fond transparent) et le JPEG sont acceptés : ce sont
 * les deux formats que le moteur PDF sait incruster.
 */
export const DATA_URI_IMAGE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/;

/**
 * Lit le cachet et les signatures enregistrés (null pour ceux absents).
 *
 * `cles` limite la lecture aux visuels dont le document a besoin : chaque
 * image pèse jusqu'à 800 Ko en base64, inutile de charger la signature du
 * comptable pour imprimer un bon de livraison.
 */
export async function lireVisuelsSignature(
  cles: readonly CleVisuel[] = CLES_VISUELS,
): Promise<VisuelsSignature> {
  const lignes = await db
    .select({ cle: parametres.cle, valeur: parametres.valeur })
    .from(parametres)
    .where(inArray(parametres.cle, [...cles]));
  const parCle = new Map(lignes.map((l) => [l.cle, l.valeur]));
  return {
    cachet: parCle.get("cachet") ?? null,
    signature_commerciale: parCle.get("signature_commerciale") ?? null,
    signature_comptabilite: parCle.get("signature_comptabilite") ?? null,
  };
}
