import { Document, Page, StyleSheet, Text, View, Image as ImagePdf } from "@react-pdf/renderer";
import { AEI_INFO } from "@/lib/constants";
import { formatMontant, formatQuantite } from "@/lib/format";
import type { TonStatut } from "@/lib/statut-ton";
import { LOGO_AEI, LOGO_HP } from "./logos";

/*
 * Charpente commune aux quatre documents remis à un tiers : facture, facture
 * proforma, bon de commande client, bon de commande fournisseur.
 *
 * ── Pourquoi un vrai PDF plutôt qu'une page HTML imprimée ────────────────
 *
 * L'ancienne mise en page était du HTML mis en forme pour l'impression. Elle
 * dépendait donc entièrement du navigateur qui l'imprimait : marges par
 * défaut, échelle, en-têtes et pieds ajoutés par le navigateur, cases « fond
 * et couleurs » cochées ou non. Un même document sortait sur une feuille chez
 * l'un et sur deux chez l'autre, et le client recevait un fichier différent
 * selon le poste d'où il avait été produit.
 *
 * Ici, la pagination est calculée par le serveur, une fois, pour tout le
 * monde. Le fichier envoyé est celui qui a été composé : ce que l'écran
 * montre est exactement ce que le client reçoit et ce que l'imprimante sort.
 *
 * ── Unités ──────────────────────────────────────────────────────────────
 *
 * Tout est en points PostScript (1/72 de pouce), l'unité du format PDF. Une
 * page A4 mesure 595 × 842 pt. `MARGE` vaut 28 pt, soit un peu moins de
 * 10 mm, la marge utilisée jusqu'ici sur le papier.
 *
 * ── Polices ─────────────────────────────────────────────────────────────
 *
 * Helvetica est l'une des quatorze polices que tout lecteur PDF possède
 * d'office : aucun fichier à embarquer, aucun téléchargement au moment du
 * rendu, donc aucune panne possible de ce côté — et rien qui alourdisse le
 * fichier remis au client. Ses chiffres sont tous de même largeur, ce qui
 * suffit à aligner les colonnes de montants sans police à chasse fixe ; le
 * Courier des polices de base, lui, aurait détonné sur une facture.
 */

const MARGE = 28;

/** Bandeau de marque (logos + raison sociale). */
const HAUTEUR_MARQUE = 96;
/** Bandeau du titre du document (libellé, numéro, date). */
const HAUTEUR_TITRE = 60;
/** Hauteur exacte de l'en-tête, réservée en haut de chaque page. */
const HAUTEUR_ENTETE = HAUTEUR_MARQUE + 4 + 2 + HAUTEUR_TITRE;
/** Hauteur exacte du pied de page, réservée en bas de chaque page. */
const HAUTEUR_PIED = 50;

export const COULEURS = {
  encre: "#1A1917",
  gris: "#6B6862",
  grisClair: "#9C9A95",
  bordure: "#D9D6D0",
  filet: "#EFEDE8",
  filetFonce: "#E6E3DD",
  fond: "#F4F3F0",
  navy: "#1E3A5F",
  orange: "#FAA755",
  cyan: "#00AEEF",
  blanc: "#FFFFFF",
} as const;

/**
 * Pendant papier de `statut-style.ts` : les mêmes tons, en couleurs plutôt
 * qu'en classes. Les deux tables lisent `statut-ton.ts`, donc un statut ne
 * peut pas être coloré ici et oublié là-bas.
 */
const TONS: Record<TonStatut, { fond: string; texte: string; bordure: string }> = {
  neutre: { fond: "#F0EEE9", texte: "#6B6862", bordure: "#D9D6D0" },
  annulee: { fond: "#F0EEE9", texte: "#9C9A95", bordure: "#D9D6D0" },
  enCours: { fond: "#EEF2F7", texte: "#1E3A5F", bordure: "#C6D2E0" },
  bon: { fond: "#E7F0EB", texte: "#14563E", bordure: "#BEDACD" },
  attention: { fond: "#FBF1E0", texte: "#8A5300", bordure: "#EBD3A8" },
  urgent: { fond: "#F8E8E6", texte: "#8A211C", bordure: "#E3BEBB" },
};

const styles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: COULEURS.encre,
    paddingTop: HAUTEUR_ENTETE + 14,
    paddingBottom: HAUTEUR_PIED + 12,
  },
  corps: { paddingHorizontal: MARGE },

  // — En-tête ————————————————————————————————————————————————
  entete: { position: "absolute", top: 0, left: 0, right: 0 },
  enteteMarque: {
    height: HAUTEUR_MARQUE,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: MARGE,
  },
  // Les deux logos occupent des cadres de même largeur : la raison sociale
  // reste ainsi exactement centrée sur la feuille, quelle que soit la forme
  // de chaque logo.
  cadreLogo: { width: 92, height: 80, alignItems: "center", justifyContent: "center" },
  enteteRaison: { flex: 1, alignItems: "center", paddingHorizontal: 10 },
  filetOrange: { height: 4, backgroundColor: COULEURS.orange },
  filetCyanFin: { height: 2, backgroundColor: COULEURS.cyan },
  enteteTitre: {
    height: HAUTEUR_TITRE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: MARGE,
  },
  cartouche: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: COULEURS.bordure,
    borderStyle: "solid",
  },
  cartoucheCase: { paddingHorizontal: 12, paddingVertical: 6, minWidth: 92 },
  cartoucheLabel: {
    fontSize: 6.5,
    fontFamily: "Helvetica-Bold",
    color: COULEURS.gris,
    letterSpacing: 0.6,
    marginBottom: 3,
  },

  // — Pied de page ———————————————————————————————————————————
  pied: { position: "absolute", bottom: 0, left: 0, right: 0 },
  filetCyan: { height: 3, backgroundColor: COULEURS.cyan },
  piedCorps: {
    height: HAUTEUR_PIED - 3,
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "space-between",
    backgroundColor: COULEURS.fond,
    // Pas de marge à droite : le badge NIF déborde jusqu'au bord du papier,
    // comme sur le papier à en-tête réel.
    paddingLeft: MARGE,
  },
  piedColonne: { justifyContent: "center", marginRight: 22 },
  piedLabel: {
    fontSize: 6,
    fontFamily: "Helvetica-Bold",
    color: COULEURS.grisClair,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  badgeNif: {
    backgroundColor: COULEURS.orange,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  numeroPage: {
    position: "absolute",
    bottom: HAUTEUR_PIED + 4,
    right: MARGE,
    fontSize: 6.5,
    color: COULEURS.grisClair,
  },

  // — Blocs de contenu ———————————————————————————————————————
  grille: { flexDirection: "row", marginBottom: 12 },
  boite: {
    flex: 1,
    borderWidth: 1,
    borderColor: COULEURS.bordure,
    borderStyle: "solid",
    borderRadius: 4,
    borderTopWidth: 3,
    borderTopColor: COULEURS.navy,
    padding: 10,
    backgroundColor: COULEURS.blanc,
  },
  boiteTitre: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: COULEURS.navy,
    letterSpacing: 0.8,
    marginBottom: 7,
  },
  rang: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 3,
  },

  // — Tableau des lignes —————————————————————————————————————
  tableauEntete: {
    flexDirection: "row",
    backgroundColor: COULEURS.navy,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  tableauCellule: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: COULEURS.blanc,
    letterSpacing: 0.6,
  },
  tableauLigne: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: COULEURS.filetFonce,
    borderBottomStyle: "solid",
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  tableauLigneAlternee: { backgroundColor: "#F7F8FA" },
  colNumero: { width: 20, color: COULEURS.grisClair },
  colQuantite: { width: 42, textAlign: "right" },
  colPrix: { width: 88, textAlign: "right" },
  colMontant: { width: 96, textAlign: "right" },

  // — Totaux —————————————————————————————————————————————————
  totaux: { alignItems: "flex-end", marginBottom: 12 },
  colonneTotaux: { width: 232 },
  totalSimple: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    marginBottom: 5,
  },
  totalPrincipal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COULEURS.navy,
    borderRadius: 4,
    borderLeftWidth: 4,
    borderLeftColor: COULEURS.orange,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  totalSecondaire: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 5,
  },

  // — Bas de document ————————————————————————————————————————
  mention: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: COULEURS.bordure,
    borderStyle: "solid",
    borderRadius: 4,
    backgroundColor: COULEURS.fond,
    marginBottom: 16,
  },
  avertissement: {
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: 4,
    padding: 8,
    marginBottom: 20,
    fontSize: 7.5,
    lineHeight: 1.4,
  },
  signatures: { flexDirection: "row" },
  signature: {
    flex: 1,
    borderWidth: 1,
    borderColor: COULEURS.bordure,
    borderStyle: "solid",
    borderRadius: 4,
    padding: 9,
  },
  signatureTrait: {
    borderTopWidth: 1,
    borderTopColor: COULEURS.bordure,
    borderTopStyle: "dashed",
    paddingTop: 3,
    fontSize: 7,
    color: COULEURS.grisClair,
    textAlign: "center",
  },
  filigrane: {
    position: "absolute",
    top: 380,
    left: 0,
    right: 0,
    textAlign: "center",
    fontFamily: "Helvetica-Bold",
    letterSpacing: 4,
    transform: "rotate(-32deg)",
  },
});

/** Une ligne d'article, telle qu'elle est stockée sur une commande. */
export type LignePdf = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
  montantLigne: number;
  /** Quantité remise au client (bon de livraison) ; null si non saisie. */
  quantiteLivree?: number | null;
};

/**
 * Enveloppe d'un document : page A4, en-tête et pied de page répétés sur
 * chaque feuille — comme sur le papier à en-tête, dont chaque feuille porte
 * la marque.
 */
export function GabaritDocument({
  titre,
  label,
  numero,
  date,
  filigrane,
  children,
}: {
  /** Titre inscrit dans les propriétés du fichier PDF. */
  titre: string;
  label: string;
  numero: string;
  date: string;
  /**
   * Mention en filigrane, en travers de chaque feuille (« ANNULÉE »,
   * « PROFORMA »…) : impossible à recadrer hors d'une photo ou d'un scan.
   */
  filigrane?: { texte: string; couleur: string; opacite?: number };
  children: React.ReactNode;
}) {
  return (
    <Document title={titre} author={AEI_INFO.nom} creator={AEI_INFO.nom} producer={AEI_INFO.nom}>
      <Page size="A4" style={styles.page}>
        {filigrane ? (
          <Text
            fixed
            style={[
              styles.filigrane,
              {
                color: filigrane.couleur,
                opacity: filigrane.opacite ?? 0.07,
                // Taille adaptée à la longueur du mot : il doit tenir sur une
                // seule ligne en travers de la feuille.
                fontSize: Math.min(92, Math.floor(470 / (filigrane.texte.length * 0.72))),
              },
            ]}
          >
            {filigrane.texte}
          </Text>
        ) : null}
        <EnTete label={label} numero={numero} date={date} />
        <View style={styles.corps}>{children}</View>
        <Text
          fixed
          style={styles.numeroPage}
          // Sur un document d'une seule feuille — le cas courant — la mention
          // n'apprendrait rien et salirait le bas de page.
          render={({ pageNumber, totalPages }) =>
            totalPages > 1 ? `Page ${pageNumber} / ${totalPages}` : ""
          }
        />
        <Text
          fixed
          style={{ position: "absolute", bottom: HAUTEUR_PIED + 4, left: MARGE, fontSize: 7, fontStyle: "italic", color: COULEURS.gris }}
          render={({ pageNumber, totalPages }) => (pageNumber === totalPages ? "Merci pour votre confiance." : "")}
        />
        <PiedDePage />
      </Page>
    </Document>
  );
}

function EnTete({ label, numero, date }: { label: string; numero: string; date: string }) {
  return (
    <View fixed style={styles.entete}>
      <View style={styles.enteteMarque}>
        <View style={styles.cadreLogo}>
          {/* Proportions d'origine du logo (248 × 215) : jamais déformé. */}
          <ImagePdf src={LOGO_AEI} style={{ width: 88, height: 76 }} />
        </View>
        <View style={styles.enteteRaison}>
          <Text
            style={{
              fontSize: 15,
              fontFamily: "Helvetica-Bold",
              color: COULEURS.navy,
              letterSpacing: 0.4,
              textAlign: "center",
            }}
          >
            {AEI_INFO.nom}
          </Text>
          <View style={{ height: 2, width: 60, backgroundColor: COULEURS.cyan, marginVertical: 5 }} />
          <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold", color: COULEURS.cyan }}>
            {AEI_INFO.tagline}
          </Text>
          <Text style={{ fontSize: 7.5, color: COULEURS.gris, marginTop: 3, textAlign: "center" }}>
            {AEI_INFO.adresse}
          </Text>
        </View>
        <View style={styles.cadreLogo}>
          <ImagePdf src={LOGO_HP} style={{ width: 66, height: 66 }} />
        </View>
      </View>
      <View style={styles.filetOrange} />
      <View style={styles.filetCyanFin} />
      <View style={styles.enteteTitre}>
        <View>
          <Text style={{ fontSize: 20, fontFamily: "Helvetica-Bold", color: COULEURS.navy, letterSpacing: 0.8 }}>
            {label}
          </Text>
          <View style={{ height: 3, width: 36, backgroundColor: COULEURS.orange, marginTop: 4 }} />
        </View>
        <View style={styles.cartouche}>
          <View style={[styles.cartoucheCase, { backgroundColor: COULEURS.navy }]}>
            <Text style={[styles.cartoucheLabel, { color: "#C7D2DE" }]}>NUMÉRO</Text>
            <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold", color: COULEURS.blanc }}>
              {numero}
            </Text>
          </View>
          <View style={styles.cartoucheCase}>
            <Text style={styles.cartoucheLabel}>DATE</Text>
            <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold" }}>{date}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function PiedDePage() {
  return (
    <View fixed style={styles.pied}>
      <View style={styles.filetCyan} />
      <View style={styles.piedCorps}>
        <View style={{ flexDirection: "row", alignItems: "stretch" }}>
          <View style={styles.piedColonne}>
            <Text style={styles.piedLabel}>TÉLÉPHONE</Text>
            <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold" }}>
              {AEI_INFO.telephones.join("  ·  ")}
            </Text>
          </View>
          <View style={styles.piedColonne}>
            <Text style={styles.piedLabel}>EMAIL</Text>
            {AEI_INFO.emails.map((email) => (
              <Text
                key={email}
                style={{ fontSize: 7, fontFamily: "Helvetica-Bold", color: COULEURS.cyan }}
              >
                {email}
              </Text>
            ))}
          </View>
        </View>
        <View style={styles.badgeNif}>
          <Text style={{ fontSize: 6, fontFamily: "Helvetica-Bold", color: COULEURS.blanc, letterSpacing: 0.6 }}>
            NIF
          </Text>
          <Text style={{ fontSize: 9, fontFamily: "Helvetica-Bold", color: COULEURS.blanc }}>
            {AEI_INFO.nif}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Les deux encadrés côte à côte en tête de document. */
export function DeuxBoites({ gauche, droite }: { gauche: React.ReactNode; droite: React.ReactNode }) {
  return (
    <View style={styles.grille} wrap={false}>
      <View style={[styles.boite, { marginRight: 12 }]}>{gauche}</View>
      <View style={styles.boite}>{droite}</View>
    </View>
  );
}

export function TitreBoite({ children }: { children: string }) {
  return <Text style={styles.boiteTitre}>{children.toUpperCase()}</Text>;
}

/**
 * Coordonnées d'un tiers — client ou fournisseur. Les champs absents ne
 * laissent pas de ligne vide : une adresse non renseignée ne doit pas se voir
 * sur le document remis.
 */
export function BlocTiers({
  titre,
  nom,
  adresse,
  telephone,
  nif,
}: {
  titre: string;
  nom: string;
  adresse?: string | null;
  telephone?: string | null;
  nif?: string | null;
}) {
  return (
    <>
      <TitreBoite>{titre}</TitreBoite>
      <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold" }}>{nom}</Text>
      {adresse ? (
        <Text style={{ fontSize: 8, color: COULEURS.gris, marginTop: 3 }}>{adresse}</Text>
      ) : null}
      {telephone ? (
        <Text style={{ fontSize: 8, color: COULEURS.gris, marginTop: 2 }}>{telephone}</Text>
      ) : null}
      {nif ? (
        <Text style={{ fontSize: 8, color: COULEURS.gris, marginTop: 2 }}>NIF : {nif}</Text>
      ) : null}
    </>
  );
}

/** Une ligne « libellé … valeur » dans l'encadré des références. */
export function Rang({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.rang}>
      <Text style={{ fontSize: 8, color: COULEURS.gris }}>{label}</Text>
      {typeof children === "string" ? (
        <Text style={{ fontSize: 8, fontFamily: "Helvetica-Bold" }}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

export function BadgeStatut({ ton, children }: { ton: TonStatut; children: string }) {
  const couleurs = TONS[ton];
  return (
    <View
      style={{
        backgroundColor: couleurs.fond,
        borderWidth: 1,
        borderColor: couleurs.bordure,
        borderStyle: "solid",
        paddingHorizontal: 5,
        paddingVertical: 2,
      }}
    >
      <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color: couleurs.texte }}>
        {children}
      </Text>
    </View>
  );
}

/**
 * Tableau des articles. Chaque ligne est insécable : elle passe entière sur la
 * feuille suivante plutôt que d'être coupée en deux par le saut de page.
 */
export function TableauLignes({
  lignes,
  libellePrix = "Prix unitaire",
  libelleMontant = "Montant",
}: {
  lignes: LignePdf[];
  libellePrix?: string;
  libelleMontant?: string;
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      {/* `fixed` sur un enfant d'un bloc qui se coupe le réinsère en tête de
          chaque suite de ce bloc — donc sur chaque feuille où le tableau
          continue, et seulement celles-là. Sans quoi la deuxième feuille
          d'une longue facture n'est qu'une colonne de chiffres sans titre.
          (Ne pas confondre avec `fixed` sur un enfant direct de `Page`, qui
          lui se répète sur toutes les feuilles : c'est ce qui fait l'en-tête
          et le pied de page.) */}
      <View style={styles.tableauEntete} fixed>
        <Text style={[styles.tableauCellule, styles.colNumero, { color: "#C7D2DE" }]}>N°</Text>
        <Text style={[styles.tableauCellule, { flex: 1 }]}>DÉSIGNATION</Text>
        <Text style={[styles.tableauCellule, styles.colQuantite]}>QTÉ</Text>
        <Text style={[styles.tableauCellule, styles.colPrix]}>{libellePrix.toUpperCase()}</Text>
        <Text style={[styles.tableauCellule, styles.colMontant]}>{libelleMontant.toUpperCase()}</Text>
      </View>
      {lignes.map((ligne, i) => (
        <View
          key={ligne.id}
          style={i % 2 === 1 ? [styles.tableauLigne, styles.tableauLigneAlternee] : styles.tableauLigne}
          wrap={false}
        >
          <Text style={styles.colNumero}>{i + 1}</Text>
          <Text style={{ flex: 1, paddingRight: 8 }}>{ligne.designation}</Text>
          <Text style={styles.colQuantite}>{formatQuantite(ligne.quantite)}</Text>
          <Text style={styles.colPrix}>{formatMontant(ligne.prixUnitaire)}</Text>
          <Text style={[styles.colMontant, { fontFamily: "Helvetica-Bold" }]}>{formatMontant(ligne.montantLigne)}</Text>
        </View>
      ))}
      <View
        style={{ borderTopWidth: 1.5, borderTopColor: COULEURS.navy, borderTopStyle: "solid", marginTop: -1 }}
      />
    </View>
  );
}

/**
 * Tableau d'un bon de livraison : quantités seulement, aucun prix — le bon
 * accompagne la marchandise et passe entre les mains du livreur et du
 * magasinier du client.
 *
 * Tant que la livraison n'a pas été saisie dans l'application, les colonnes
 * « Livré » et « Non livré » restent vides, assez hautes pour être remplies à
 * la main au moment de la remise.
 */
export function TableauLivraison({ lignes }: { lignes: LignePdf[] }) {
  const colonne = { width: 74, textAlign: "right" as const };
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={styles.tableauEntete} fixed>
        <Text style={[styles.tableauCellule, styles.colNumero, { color: "#C7D2DE" }]}>N°</Text>
        <Text style={[styles.tableauCellule, { flex: 1 }]}>DÉSIGNATION</Text>
        <Text style={[styles.tableauCellule, colonne]}>QTÉ COMMANDÉE</Text>
        <Text style={[styles.tableauCellule, colonne]}>LIVRÉ</Text>
        <Text style={[styles.tableauCellule, colonne]}>NON LIVRÉ</Text>
      </View>
      {lignes.map((ligne, i) => {
        const livree = ligne.quantiteLivree ?? null;
        const nonLivree = livree === null ? null : Math.max(0, ligne.quantite - livree);
        return (
          <View
            key={ligne.id}
            style={[
              styles.tableauLigne,
              i % 2 === 1 ? styles.tableauLigneAlternee : {},
              livree === null ? { minHeight: 26 } : {},
            ]}
            wrap={false}
          >
            <Text style={styles.colNumero}>{i + 1}</Text>
            <Text style={{ flex: 1, paddingRight: 8 }}>{ligne.designation}</Text>
            <Text style={[colonne, { fontFamily: "Helvetica-Bold" }]}>{formatQuantite(ligne.quantite)}</Text>
            <Text style={colonne}>{livree === null ? "" : formatQuantite(livree)}</Text>
            <Text style={[colonne, nonLivree ? { fontFamily: "Helvetica-Bold", color: "#8A5300" } : {}]}>
              {nonLivree === null ? "" : formatQuantite(nonLivree)}
            </Text>
          </View>
        );
      })}
      <View
        style={{ borderTopWidth: 1.5, borderTopColor: COULEURS.navy, borderTopStyle: "solid", marginTop: -1 }}
      />
    </View>
  );
}

/** Colonne des totaux, alignée à droite sous le tableau. */
export function BlocTotaux({ children, tampon }: { children: React.ReactNode; tampon?: React.ReactNode }) {
  return (
    <View style={[styles.totaux, { position: "relative" }]} wrap={false}>
      {tampon}
      <View style={styles.colonneTotaux}>{children}</View>
    </View>
  );
}

export function TotalSimple({ label, montant }: { label: string; montant: number }) {
  return (
    <View style={styles.totalSimple}>
      <Text style={{ color: COULEURS.gris }}>{label}</Text>
      <Text>{formatMontant(montant)}</Text>
    </View>
  );
}

export function TotalPrincipal({ label, montant }: { label: string; montant: number }) {
  return (
    <View style={styles.totalPrincipal}>
      <Text style={{ fontSize: 9.5, fontFamily: "Helvetica-Bold", color: COULEURS.blanc }}>
        {label}
      </Text>
      <Text style={{ fontSize: 12, fontFamily: "Helvetica-Bold", color: COULEURS.blanc }}>
        {formatMontant(montant)}
      </Text>
    </View>
  );
}

export function TotalSecondaire({
  label,
  montant,
  ton,
}: {
  label: string;
  montant: number;
  ton: TonStatut;
}) {
  const couleurs = TONS[ton];
  return (
    <View
      style={[
        styles.totalSecondaire,
        { backgroundColor: couleurs.fond, borderColor: couleurs.bordure },
      ]}
    >
      <Text style={{ fontSize: 8, fontFamily: "Helvetica-Bold", color: couleurs.texte }}>
        {label}
      </Text>
      <Text style={{ fontSize: 8, fontFamily: "Helvetica-Bold", color: couleurs.texte }}>
        {formatMontant(montant)}
      </Text>
    </View>
  );
}

/**
 * Bandeau de conditions commerciales (délai de livraison, garantie,
 * validité) : une case par condition, côte à côte. Une condition non
 * renseignée n'apparaît pas.
 */
export function BlocConditions({ conditions }: { conditions: { label: string; valeur: string | null | undefined }[] }) {
  const visibles = conditions.filter((c) => c.valeur);
  if (visibles.length === 0) return null;
  return (
    <View
      wrap={false}
      style={{
        flexDirection: "row",
        borderWidth: 1,
        borderColor: COULEURS.bordure,
        borderStyle: "solid",
        borderLeftWidth: 3,
        borderLeftColor: COULEURS.cyan,
        marginBottom: 12,
      }}
    >
      {visibles.map((c, i) => (
        <View
          key={c.label}
          style={{
            flex: 1,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderLeftWidth: i === 0 ? 0 : 1,
            borderLeftColor: COULEURS.filetFonce,
            borderLeftStyle: "solid",
          }}
        >
          <Text style={styles.boiteTitre}>{c.label.toUpperCase()}</Text>
          <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>{c.valeur}</Text>
        </View>
      ))}
    </View>
  );
}

/** La phrase « Arrêtée la présente facture à la somme de… ». */
export function MentionMontant({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.mention} wrap={false}>
      <View style={{ width: 4, backgroundColor: COULEURS.orange, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 }} />
      <Text style={{ flex: 1, fontSize: 8.5, fontStyle: "italic", paddingVertical: 8, paddingHorizontal: 10, lineHeight: 1.4 }}>
        {children}
      </Text>
    </View>
  );
}

/**
 * Tampon incliné, posé à côté des totaux (« PAYÉE »…). Comme un tampon
 * encreur : cadre double, couleur franche, légère rotation.
 */
export function Tampon({ texte, couleur, detail }: { texte: string; couleur: string; detail?: string }) {
  return (
    <View
      style={{
        position: "absolute",
        left: 30,
        top: 6,
        transform: "rotate(-12deg)",
        borderWidth: 2.5,
        borderColor: couleur,
        borderStyle: "solid",
        borderRadius: 6,
        padding: 2,
        opacity: 0.85,
      }}
    >
      <View
        style={{
          borderWidth: 1,
          borderColor: couleur,
          borderStyle: "solid",
          borderRadius: 4,
          paddingHorizontal: 14,
          paddingVertical: 5,
          alignItems: "center",
        }}
      >
        <Text style={{ fontSize: 20, fontFamily: "Helvetica-Bold", color: couleur, letterSpacing: 3 }}>{texte}</Text>
        {detail ? <Text style={{ fontSize: 7, fontFamily: "Helvetica-Bold", color: couleur, marginTop: 1 }}>{detail}</Text> : null}
      </View>
    </View>
  );
}

/** Encadré d'avertissement — la mention légale de la proforma. */
export function Avertissement({ ton, children }: { ton: TonStatut; children: React.ReactNode }) {
  const couleurs = TONS[ton];
  return (
    <View
      style={[
        styles.avertissement,
        { backgroundColor: couleurs.fond, borderColor: couleurs.bordure },
      ]}
      wrap={false}
    >
      <Text style={{ color: couleurs.texte, fontSize: 7.5, lineHeight: 1.4 }}>{children}</Text>
    </View>
  );
}

/** Cachet et signatures importés dans les Paramètres. */
export type VisuelsPdf = {
  cachet: string | null;
  signature_commerciale?: string | null;
  signature_comptabilite?: string | null;
};

/** Service d'AEI qui signe le document. */
export type ServiceSignataire = "commerciale" | "comptabilite";

const SERVICES: Record<ServiceSignataire, { libelle: string; cle: "signature_commerciale" | "signature_comptabilite" }> = {
  commerciale: { libelle: "Direction commerciale", cle: "signature_commerciale" },
  comptabilite: { libelle: "Comptabilité", cle: "signature_comptabilite" },
};

const HAUTEUR_VISUELS = 84;

/**
 * Blocs de signature. Le bloc AEI est toujours à droite ; le bloc du
 * cosignataire (client, fournisseur), à gauche, est facultatif : une
 * proforma, par exemple, n'est signée que par AEI.
 *
 * Le bloc AEI est intitulé du nom du service signataire (Direction
 * commerciale pour une proforma, Comptabilité pour une facture) — à défaut,
 * « Pour ABDELDJELIL ETUDE INFORMATIQUE » — et y incruste, s'ils ont été
 * importés dans les Paramètres, le cachet de l'entreprise et la signature de
 * ce service — la signature posée en travers du cachet, comme à la main. Sans
 * image, la zone reste vide pour un cachet et une signature manuscrits.
 */
export function Signatures({
  cosignataire,
  service,
  visuels,
}: {
  cosignataire?: { titre: string; mention?: string };
  service?: ServiceSignataire;
  visuels?: VisuelsPdf;
}) {
  const cachet = visuels?.cachet ?? null;
  const infosService = service ? SERVICES[service] : null;
  const signature = infosService ? (visuels?.[infosService.cle] ?? null) : null;
  const avecVisuel = Boolean(cachet || signature);
  const hauteurZone = avecVisuel ? HAUTEUR_VISUELS : 46;

  return (
    <View style={styles.signatures} wrap={false}>
      {cosignataire ? (
        <View style={[styles.signature, { marginRight: 16 }]}>
          <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color: COULEURS.navy, letterSpacing: 0.4 }}>
            {cosignataire.titre.toUpperCase()}
          </Text>
          {/* Même hauteur que le bloc AEI : les deux traits restent alignés. */}
          <View style={{ height: hauteurZone }} />
          <Text style={styles.signatureTrait}>{cosignataire.mention ?? "Signature"}</Text>
        </View>
      ) : (
        // Garde le bloc AEI sur la moitié droite de la feuille, à sa place
        // habituelle, plutôt que de l'étirer sur toute la largeur.
        <View style={{ flex: 1, marginRight: 16 }} />
      )}
      <View style={styles.signature}>
        {/* Le service signataire remplace la mention « Pour AEI » : la
            proforma est signée « Direction commerciale », la facture
            « Comptabilité ». Les autres documents gardent « Pour AEI ». */}
        <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color: COULEURS.navy, letterSpacing: 0.4 }}>
          {infosService ? infosService.libelle.toUpperCase() : `POUR ${AEI_INFO.nom}`}
        </Text>
        <View style={{ height: hauteurZone, flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
          {cachet ? (
            <ImagePdf src={cachet} style={{ maxHeight: HAUTEUR_VISUELS - 4, maxWidth: 130, objectFit: "contain" }} />
          ) : null}
          {signature ? (
            <ImagePdf
              src={signature}
              style={{
                maxHeight: HAUTEUR_VISUELS - 20,
                maxWidth: 150,
                objectFit: "contain",
                // Chevauche le cachet : la signature est posée par-dessus.
                marginLeft: cachet ? -55 : 0,
              }}
            />
          ) : null}
        </View>
        <Text style={styles.signatureTrait}>Signature et cachet</Text>
      </View>
    </View>
  );
}
