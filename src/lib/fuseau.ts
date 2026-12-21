/**
 * Heure légale du Tchad (Africa/Ndjamena) : UTC+1 toute l'année, sans heure
 * d'été.
 *
 * Le serveur, lui, tourne en UTC (Vercel). Tout calcul « au jour près » fait
 * avec les méthodes locales de `Date` (`getDate`, `setHours`…) se faisait donc
 * en heure de Greenwich : entre minuit et une heure du matin à N'Djaména, un
 * document daté du jour s'imprimait à la date de la veille, une facture émise
 * le 1er janvier prenait le numéro de l'année précédente, et la date du jour
 * était refusée comme « dans le futur ».
 *
 * Le décalage étant fixe, il suffit de l'ajouter puis de lire les champs UTC :
 * aucune dépendance aux données de fuseaux de l'environnement d'exécution.
 */
const DECALAGE_MS = 60 * 60 * 1000;

export type PartiesDate = {
  annee: number;
  /** 1 à 12. */
  mois: number;
  jour: number;
  heure: number;
  minute: number;
};

/** Date et heure telles qu'on les lit sur une horloge à N'Djaména. */
export function partiesTchad(date: Date): PartiesDate {
  const d = new Date(date.getTime() + DECALAGE_MS);
  return {
    annee: d.getUTCFullYear(),
    mois: d.getUTCMonth() + 1,
    jour: d.getUTCDate(),
    heure: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

/**
 * Instant correspondant à une heure donnée d'un jour du calendrier tchadien.
 * `mois` va de 1 à 12 ; un jour hors limites déborde comme avec `Date.UTC`.
 */
export function instantTchad(
  annee: number,
  mois: number,
  jour: number,
  heure = 0,
  minute = 0,
  seconde = 0,
  milliseconde = 0,
): Date {
  return new Date(Date.UTC(annee, mois - 1, jour, heure, minute, seconde, milliseconde) - DECALAGE_MS);
}

/** Dernière milliseconde du jour (heure du Tchad) contenant `date`. */
export function finDeJourneeTchad(date: Date): Date {
  const { annee, mois, jour } = partiesTchad(date);
  return instantTchad(annee, mois, jour, 23, 59, 59, 999);
}
