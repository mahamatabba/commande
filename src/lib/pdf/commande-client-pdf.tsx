import { formatDate } from "@/lib/format";
import { MODE_REGLEMENT_LABEL, STATUT_COMMANDE_CLIENT_LABEL, libelle } from "@/lib/libelles";
import { TON_COMMANDE_CLIENT, tonDe } from "@/lib/statut-ton";
import {
  BadgeStatut,
  BlocTiers,
  DeuxBoites,
  GabaritDocument,
  Rang,
  Signatures,
  TableauLivraison,
  TitreBoite,
  type LignePdf,
  type VisuelsPdf,
} from "./gabarit";

export type DonneesCommandeClient = {
  numero: string;
  dateCommande: Date;
  statut: string;
  modeReglement: string;
  client: {
    nom: string;
    prenom: string | null;
    raisonSociale: string | null;
    adresse: string | null;
    telephone: string | null;
    nif: string | null;
  };
  lignes: LignePdf[];
};

function nomAffiche(c: { nom: string; prenom: string | null; raisonSociale: string | null }) {
  if (c.raisonSociale) return c.raisonSociale;
  return c.prenom ? `${c.nom} ${c.prenom}` : c.nom;
}

/**
 * Bon de livraison d'une vente. Il atteste la remise de la marchandise, pas
 * son prix : ni prix unitaire, ni montant, ni somme en toutes lettres — c'est
 * le rôle de la facture. Seules les quantités commandées, livrées et restant
 * à livrer y figurent.
 */
export function CommandeClientPdf({ commande, visuels }: { commande: DonneesCommandeClient; visuels?: VisuelsPdf }) {
  return (
    <GabaritDocument
      titre={`Bon de livraison ${commande.numero}`}
      label="BON DE LIVRAISON"
      numero={commande.numero}
      date={formatDate(commande.dateCommande)}
      filigrane={commande.statut === "ANNULEE" ? { texte: "ANNULÉ", couleur: "#C6564C", opacite: 0.12 } : undefined}
    >
      <DeuxBoites
        gauche={
          <BlocTiers
            titre="Client"
            nom={nomAffiche(commande.client)}
            adresse={commande.client.adresse}
            telephone={commande.client.telephone}
            nif={commande.client.nif}
          />
        }
        droite={
          <>
            <TitreBoite>Détails</TitreBoite>
            <Rang label="Statut">
              <BadgeStatut ton={tonDe(TON_COMMANDE_CLIENT, commande.statut)}>
                {libelle(STATUT_COMMANDE_CLIENT_LABEL, commande.statut)}
              </BadgeStatut>
            </Rang>
            <Rang label="Mode de règlement">
              {libelle(MODE_REGLEMENT_LABEL, commande.modeReglement)}
            </Rang>
          </>
        }
      />

      <TableauLivraison lignes={commande.lignes} />

      <Signatures
        cosignataire={{ titre: "Reçu par — Le Client", mention: "Date, nom et signature" }}
        visuels={visuels}
      />
    </GabaritDocument>
  );
}
