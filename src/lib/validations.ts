import { z } from "zod";
import { TAUX_TVA_STANDARD } from "@/lib/constants";
import { finDeJourneeTchad } from "@/lib/fuseau";

/**
 * Bornes de saisie des dates. Sans elles, une faute de frappe (2206 au lieu
 * de 2026) passe en base sans bruit et fausse durablement les statistiques :
 * la ligne sort de toutes les périodes consultées et devient introuvable.
 *
 * Borne basse : 2000, antérieure à toute activité saisissable.
 * Borne haute : fin du jour courant à l'heure du Tchad — on ne facture pas
 * dans le futur.
 */
const DATE_MIN = new Date("2000-01-01T00:00:00.000Z");


const dateMetier = z.coerce
  .date({ message: "Date invalide" })
  .refine((d) => d >= DATE_MIN, "Date trop ancienne (avant 2000)")
  .refine(
    (d) => d <= finDeJourneeTchad(new Date()),
    "La date ne peut pas être dans le futur",
  );

/**
 * Taux de TVA saisi en pourcentage. Accepte la virgule française (« 19,25 »)
 * aussi bien que le point : sans cette tolérance, « 19,25 » n'était pas un
 * nombre, la valeur était écartée et c'est le taux par défaut qui finissait
 * sur la facture.
 */
export const tauxTvaSaisi = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().replace(",", ".") : v),
  z.coerce
    .number({ message: "Le taux de TVA doit être un nombre" })
    .min(0, "Le taux de TVA ne peut pas être négatif")
    .max(100, "Le taux de TVA ne peut pas dépasser 100 %")
    // Deux décimales au plus : c'est la précision de la colonne en base.
    .transform((n) => Math.round(n * 100) / 100),
);

/**
 * Montant saisi en francs, éventuellement avec des espaces de milliers
 * (« 450 000 ») : les champs de montant les affichent pour la lisibilité, et
 * c'est cette forme qui arrive dans le FormData.
 */
const sansEspaces = (v: unknown) => (typeof v === "string" ? v.replace(/[\s\u00a0\u202f]/g, "") : v);

/** Texte libre facultatif borné à la taille de la colonne (255). */
const optionalCourt = z
  .string()
  .max(255, "255 caractères maximum")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v.trim() || null : null));

const optionalTexte = z
  .string()
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));

const optionalEmail = z
  .string()
  .email("Email invalide")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));

export const fournisseurSchema = z.object({
  nom: z.string().min(1, "Le nom est requis"),
  adresse: optionalTexte,
  telephone: z.string().min(1, "Le téléphone est requis"),
  email: optionalEmail,
  nif: optionalTexte,
});
export type FournisseurInput = z.infer<typeof fournisseurSchema>;

export const clientSchema = z.object({
  nom: z.string().min(1, "Le nom est requis"),
  prenom: optionalTexte,
  raisonSociale: optionalTexte,
  telephone: z.string().min(1, "Le téléphone est requis"),
  email: optionalEmail,
  adresse: optionalTexte,
  nif: optionalTexte,
  // Case à cocher : absente du FormData quand elle n'est pas cochée.
  exonereTva: z
    .union([z.literal("on"), z.literal("true"), z.literal("")])
    .optional()
    .transform((v) => v === "on" || v === "true"),
});
export type ClientInput = z.infer<typeof clientSchema>;

export const articleSchema = z.object({
  code: z.string().min(1, "Le code est requis"),
  designation: z.string().min(1, "La désignation est requise"),
  prixAchatIndicatif: z.preprocess(sansEspaces, z.coerce.number().int().min(0)),
  prixVente: z.preprocess(sansEspaces, z.coerce.number().int().min(0)),
  tauxTva: z.preprocess(
    (v) => (v === "" || v == null ? TAUX_TVA_STANDARD : v),
    tauxTvaSaisi,
  ),
});
export type ArticleInput = z.infer<typeof articleSchema>;

// Quantité : bornée par le haut pour qu'une saisie accidentelle (un code-barre
// collé dans le champ) échoue ici plutôt qu'en dépassement numeric(10,2).
export const ligneSchema = z.object({
  articleId: z.number().int().positive().nullable(),
  designation: z.string().min(1, "La désignation est requise"),
  quantite: z
    .number({ message: "La quantité doit être un nombre" })
    .positive("La quantité doit être supérieure à 0")
    .max(100_000, "Quantité trop élevée"),
  prixUnitaire: z
    .number({ message: "Le prix doit être un nombre" })
    .min(0, "Le prix ne peut pas être négatif")
    .max(1_000_000_000, "Prix trop élevé"),
});
export type LigneInput = z.infer<typeof ligneSchema>;

export const commandeFournisseurSchema = z.object({
  fournisseurId: z.coerce.number().int().positive("Le fournisseur est requis"),
  dateCommande: dateMetier,
  lignes: z.array(ligneSchema).min(1, "Au moins une ligne est requise"),
});
export type CommandeFournisseurInput = z.infer<typeof commandeFournisseurSchema>;

export const commandeClientSchema = z.object({
  clientId: z.coerce.number().int().positive("Le client est requis"),
  dateCommande: dateMetier,
  modeReglement: z.enum(["ESPECES", "BON_DE_COMMANDE"]),
  lignes: z.array(ligneSchema).min(1, "Au moins une ligne est requise"),
});
export type CommandeClientInput = z.infer<typeof commandeClientSchema>;

/**
 * Régime de TVA choisi au moment d'émettre la facture. Le choix est explicite
 * — jamais déduit silencieusement — parce qu'il change le montant réclamé au
 * client. La fiche client ne fait que proposer la valeur par défaut.
 */
export const emissionFactureSchema = z.object({
  commandeClientId: z.coerce.number().int().positive("La commande client est requise"),
  regimeTva: z.enum(["ASSUJETTI", "EXONERE"], {
    message: "Précisez si la facture est soumise à la TVA",
  }),
  tauxTva: tauxTvaSaisi,
});
export type EmissionFactureInput = z.infer<typeof emissionFactureSchema>;

/**
 * Établissement d'une facture proforma. Même choix de régime de TVA que pour
 * une facture — c'est le montant annoncé au client qui en dépend — plus une
 * durée de validité, car une offre chiffrée ne peut pas rester opposable
 * indéfiniment.
 */
export const emissionProformaSchema = z.object({
  commandeClientId: z.coerce.number().int().positive("La commande client est requise"),
  regimeTva: z.enum(["ASSUJETTI", "EXONERE"], {
    message: "Précisez si la proforma est soumise à la TVA",
  }),
  validiteJours: z.coerce
    .number({ message: "La durée de validité doit être un nombre de jours" })
    .int("La durée de validité doit être un nombre entier de jours")
    .min(1, "La proforma doit être valable au moins un jour")
    .max(365, "La durée de validité ne peut pas dépasser un an"),
  tauxTva: tauxTvaSaisi,
  delaiLivraison: optionalCourt,
  garantie: optionalCourt,
});
export type EmissionProformaInput = z.infer<typeof emissionProformaSchema>;

/**
 * Passage d'une facture au statut « payée » depuis l'écran facture. Ce n'est
 * pas un simple changement de statut : un encaissement réel du reste à payer
 * est enregistré, il entre en caisse et doit donc porter son moyen et sa date.
 */
export const marquagePaiementSchema = z.object({
  dateReglement: dateMetier,
  moyen: z.enum(["ESPECES", "VIREMENT", "MOBILE_MONEY"]),
  commentaire: optionalTexte,
});
export type MarquagePaiementInput = z.infer<typeof marquagePaiementSchema>;

export const reglementSchema = z.object({
  cible: z.enum(["facture", "commande_fournisseur"]),
  cibleId: z.coerce.number().int().positive(),
  montant: z.preprocess(sansEspaces, z.coerce.number().int().positive("Le montant doit être positif")),
  dateReglement: dateMetier,
  moyen: z.enum(["ESPECES", "VIREMENT", "MOBILE_MONEY"]),
  commentaire: optionalTexte,
});
export type ReglementInput = z.infer<typeof reglementSchema>;

export const annulationSchema = z.object({
  motif: z.string().min(3, "Le motif est requis (3 caractères minimum)"),
});
export type AnnulationInput = z.infer<typeof annulationSchema>;

export const correctionCommandeClientSchema = z.object({
  modeReglement: z.enum(["ESPECES", "BON_DE_COMMANDE"]),
});
export type CorrectionCommandeClientInput = z.infer<typeof correctionCommandeClientSchema>;

/**
 * Quantités livrées d'une vente, ligne par ligne. `null` efface la saisie
 * (livraison pas encore faite) : le bon de livraison laisse alors les cases
 * vides, à remplir à la main.
 */
export const livraisonSchema = z.object({
  lignes: z
    .array(
      z.object({
        id: z.number().int().positive(),
        quantiteLivree: z
          .number({ message: "Quantité livrée invalide" })
          .min(0, "La quantité livrée ne peut pas être négative")
          .transform((n) => Math.round(n * 100) / 100)
          .nullable(),
      }),
    )
    .min(1, "Aucune ligne à enregistrer"),
});
export type LivraisonInput = z.infer<typeof livraisonSchema>;

export const utilisateurCreationSchema = z.object({
  email: z.string().email("Email invalide"),
  nomComplet: z.string().min(1, "Le nom est requis"),
  role: z.enum(["AGENT", "SUPERVISEUR", "ADMIN"]),
  motDePasse: z.string().min(8, "8 caractères minimum"),
});
export type UtilisateurCreationInput = z.infer<typeof utilisateurCreationSchema>;

export const utilisateurModificationSchema = z.object({
  nomComplet: z.string().min(1, "Le nom est requis"),
  role: z.enum(["AGENT", "SUPERVISEUR", "ADMIN"]),
  actif: z.coerce.boolean(),
});
export type UtilisateurModificationInput = z.infer<typeof utilisateurModificationSchema>;

/**
 * Modification d'une proforma encore en circulation : mêmes conditions qu'à
 * l'établissement, plus les lignes chiffrées (prix négocié, quantité revue).
 */
export const modificationProformaSchema = emissionProformaSchema
  .omit({ commandeClientId: true })
  .extend({ lignes: z.array(ligneSchema).min(1, "Au moins une ligne est requise") });
export type ModificationProformaInput = z.infer<typeof modificationProformaSchema>;
