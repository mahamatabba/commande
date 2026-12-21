/**
 * Identifiant de l'URL, ou `null` s'il n'en est pas un.
 *
 * `Number("12abc")` vaut `NaN`, mais `Number("")` vaut `0` et
 * `Number(" 12 ")` vaut 12 : sans contrôle explicite, une URL malformée
 * partait chercher le document n° 0 en base.
 */
export function lireId(valeur: string): number | null {
  if (!/^\d+$/.test(valeur)) return null;
  const id = Number(valeur);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
