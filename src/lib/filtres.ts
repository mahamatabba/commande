/**
 * Lecture des filtres passés dans l'URL.
 *
 * Deux règles :
 *
 * 1. Une valeur illisible est IGNORÉE, jamais transmise à la base. Un favori
 *    périmé, un lien tronqué ou une adresse recopiée à la main ne doivent pas
 *    produire une erreur PostgreSQL — le filtre est simplement écarté et
 *    l'écran s'affiche.
 *
 * 2. La borne « Au » couvre la journée entière. `new Date("2026-09-13")` vaut
 *    minuit : comparé tel quel, il exclut tous les documents du jour même.
 *    C'est la cause du « aucune facture » sur une recherche du jour.
 */

import { instantTchad } from "@/lib/fuseau";

const FORMAT_DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Début du jour demandé, ou undefined si la valeur n'est pas une date. */
export function bornerDebut(valeur: string | undefined): Date | undefined {
  const jour = lireDate(valeur);
  return jour ? instantTchad(jour.annee, jour.mois, jour.jour) : undefined;
}

/** Fin du jour demandé (23:59:59.999), pour que « Au » inclue la journée. */
export function bornerFin(valeur: string | undefined): Date | undefined {
  const jour = lireDate(valeur);
  return jour ? instantTchad(jour.annee, jour.mois, jour.jour, 23, 59, 59, 999) : undefined;
}

function lireDate(valeur: string | undefined): { annee: number; mois: number; jour: number } | undefined {
  if (!valeur || !FORMAT_DATE_ISO.test(valeur)) return undefined;
  // Découpage explicite, puis lecture à l'heure du Tchad : le jour demandé
  // est celui du calendrier de N'Djaména, quel que soit le fuseau du serveur.
  const [annee, mois, jour] = valeur.split("-").map(Number);
  // `Date.UTC(2026, 12, 45)` ne renvoie pas une erreur : il déborde sur un
  // autre mois. On vérifie donc que la date construite correspond bien à ce
  // qui était demandé, sinon le filtre porterait sur une période inattendue.
  const d = new Date(Date.UTC(annee, mois - 1, jour));
  const correspond =
    d.getUTCFullYear() === annee && d.getUTCMonth() === mois - 1 && d.getUTCDate() === jour;
  return correspond ? { annee, mois, jour } : undefined;
}

/**
 * Ne retient la valeur que si elle fait partie des statuts connus. Évite
 * d'envoyer un texte arbitraire à une comparaison sur un type énuméré
 * PostgreSQL, qui échouerait avec une erreur non rattrapée.
 */
export function lireStatut<T extends string>(
  valeur: string | undefined,
  statutsAutorises: readonly T[],
): T | undefined {
  if (!valeur) return undefined;
  return (statutsAutorises as readonly string[]).includes(valeur)
    ? (valeur as T)
    : undefined;
}

export const STATUTS_FACTURE = [
  "NON_PAYEE",
  "PARTIELLEMENT_PAYEE",
  "SOLDEE",
  "ANNULEE",
] as const;

export const STATUTS_PROFORMA = ["EMISE", "CONVERTIE", "ANNULEE"] as const;

export const STATUTS_COMMANDE_CLIENT = [
  "BROUILLON",
  "VALIDEE",
  "FACTUREE",
  "ANNULEE",
] as const;

export const STATUTS_COMMANDE_FOURNISSEUR = [
  "BROUILLON",
  "VALIDEE",
  "RECUE",
  "ANNULEE",
] as const;

/** Pagination d'une liste : page ≥ 1, taille bornée. */
export function lirePage(valeur: string | undefined): number {
  const page = Number(valeur);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/**
 * Ramène une demande de page dans les limites réelles de la liste.
 *
 * Sans ce cadrage, `?page=999` renvoie un tableau vide sans explication : la
 * requête part avec un décalage supérieur au nombre de lignes. On affiche
 * plutôt la dernière page existante. Le cas arrive tout seul — il suffit de
 * resserrer un filtre en restant sur la page 4.
 */
export function bornerPagination(
  page: number,
  total: number,
  parPage: number,
): { nbPages: number; pageCourante: number; decalage: number } {
  const nbPages = Math.max(1, Math.ceil(total / parPage));
  const pageCourante = Math.min(Math.max(page, 1), nbPages);
  return { nbPages, pageCourante, decalage: (pageCourante - 1) * parPage };
}

/** Paramètres d'URL d'une liste, tels que `searchParams` les livre. */
export type ParamsListe = Record<string, string | string[] | undefined>;

/**
 * Lien vers une autre page de la MÊME liste : tous les paramètres courants
 * sont réécrits, seul `page` change.
 *
 * C'est la raison d'être de cette fonction. Un lien construit à la main
 * (`?page=2`) efface le statut et les dates que l'utilisateur venait de
 * saisir : il arrive sur la page 2 d'une autre liste, avec des lignes qui
 * n'ont plus de rapport, sans avoir rien fait de mal.
 */
export function lienPagination(base: string, params: ParamsListe, page: number): string {
  const recherche = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(params)) {
    if (cle === "page" || valeur === undefined) continue;
    for (const v of Array.isArray(valeur) ? valeur : [valeur]) {
      if (v !== "") recherche.append(cle, v);
    }
  }
  recherche.set("page", String(page));
  return `${base}?${recherche.toString()}`;
}
