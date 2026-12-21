import Link from "next/link";
import { notFound } from "next/navigation";
import { lireId } from "@/lib/identifiant";
import { auth } from "@/auth";
import { db } from "@/db";
import { can, requirePermission } from "@/lib/permissions";
import { formatDate, formatMontant } from "@/lib/format";
import { formatTaux } from "@/lib/tva";
import { STATUT_FACTURE_LABEL, libelle } from "@/lib/libelles";
import { STATUT_FACTURE_BADGE } from "@/lib/statut-style";
// Sous-composants importés à plat (`TableThead`) et non en notation pointée
// (`Table.Thead`) : dans un composant serveur, `Table` n'est qu'une référence
// vers @mantine/core, et `.Thead` y désigne un export qui n'existe pas. Le
// composant vaut alors `undefined` au rendu et la page casse.
import { Badge, Button, Group, Paper, Stack, Table, TableTbody, TableTd, TableTh, TableThead, TableTr, Text, Title, ThemeIcon } from "@mantine/core";
import { AnnulationDialog } from "@/components/shared/annulation-dialog";
import { ApercuDocumentDialog } from "@/components/documents/apercu-document-dialog";
import { MarquerPayeeDialog } from "@/components/factures/marquer-payee-dialog";
import { SuppressionDialog } from "@/components/shared/suppression-dialog";
import { annulerFacture, marquerFacturePayee, supprimerFacture } from "../actions";
import { ReglementsFactureTable } from "./reglements-table";
import { FileText } from "lucide-react";
import { BandeauConfirmation } from "@/components/documents/bandeau-confirmation";
import { LienRetour } from "@/components/shared/lien-retour";
import { PartagerDocument } from "@/components/documents/partager-document";

function nomAffiche(c: { nom: string; prenom: string | null; raisonSociale: string | null }) {
  if (c.raisonSociale) return c.raisonSociale;
  return c.prenom ? `${c.nom} ${c.prenom}` : c.nom;
}

export default async function PageFacture({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nouveau?: string }>;
}) {
  const { id } = await params;
  const { nouveau } = await searchParams;
  const factureId = lireId(id);
  // Une URL malformée (« /…/abc ») donne une page 404, pas une erreur SQL.
  if (factureId === null) notFound();
  const session = await auth();
  requirePermission(session, "factures:read");
  const peutVoirImpayes = can(session, "impayes:read");
  const peutVoirEncaissements = can(session, "encaissements:read");
  const peutAnnuler = can(session, "annulation:effectuer");
  const peutRegler = can(session, "reglements:saisir");

  const facture = await db.query.factures.findFirst({
    where: (f, { eq }) => eq(f.id, factureId),
    with: {
      client: true,
      commandeClient: { with: { lignes: { orderBy: (l, { asc }) => asc(l.id) } } },
      reglements: true,
      // Chiffrage dont cette facture est issue, quand elle vient d'une
      // conversion : sans ce lien, retrouver l'offre acceptée par le client
      // obligerait à fouiller le journal d'activité.
      proformaOrigine: true,
    },
  });

  if (!facture) notFound();

  // `resteAPayer` est une colonne calculée par la base ; la soustraction n'est
  // qu'un filet de sécurité pour le cas où elle ne serait pas remontée.
  const resteAPayer = facture.resteAPayer ?? facture.montantTotal - facture.montantRegle;
  const encaissable = facture.statut !== "ANNULEE" && resteAPayer > 0;

  return (
    <Stack gap="xl">
      <LienRetour href="/factures" libelle="Factures" />
      <Paper withBorder radius="lg" p="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
          <Group gap="md" wrap="nowrap" align="flex-start">
            <ThemeIcon size={52} radius="lg" variant="light" color="brand" visibleFrom="xs">
              <FileText size={26} strokeWidth={1.8} />
            </ThemeIcon>
            <div>
              <Group gap="xs">
                <Title order={1} size="h2" fw={800} className="font-mono tabular-nums">{facture.numero}</Title>
                {peutVoirImpayes && (
                  <Badge {...STATUT_FACTURE_BADGE[facture.statut]}>
                    {libelle(STATUT_FACTURE_LABEL, facture.statut)}
                  </Badge>
                )}
              </Group>
              <Text size="sm" c="dimmed" mt={4}>
                <Link href={`/clients/${facture.client.id}`} className="hover:underline">
                  {nomAffiche(facture.client)}
                </Link>{" "}
                · <span className="font-mono tabular-nums">{formatDate(facture.dateFacture)}</span>
              </Text>
            </div>
          </Group>
          <Group gap="xs" wrap="wrap">
            <ApercuDocumentDialog
              href={`/factures/${facture.id}/pdf`}
              titre={`Facture ${facture.numero}`}
              nomFichier={`facture-${facture.numero}`}
              trigger={<Button variant="outline">Voir la facture</Button>}
            />
            <PartagerDocument
              href={`/factures/${facture.id}/pdf`}
              nomFichier={`facture-${facture.numero}`}
              libelleDocument={`la facture ${facture.numero}`}
              telephone={facture.client.telephone}
              email={facture.client.email}
            />
            {peutRegler && encaissable && (
              <MarquerPayeeDialog
                action={marquerFacturePayee.bind(null, facture.id)}
                resteAPayer={resteAPayer}
              />
            )}
            {peutAnnuler && facture.statut !== "ANNULEE" && (
              <AnnulationDialog
                action={annulerFacture.bind(null, facture.id)}
                titre="Annuler la facture"
                description="L'annulation est définitive et tracée. Si la facture est déjà réglée, un mouvement de caisse inverse sera généré automatiquement."
              />
            )}
            {peutAnnuler && facture.statut === "ANNULEE" && (
              <SuppressionDialog
                action={supprimerFacture.bind(null, facture.id)}
                titre={`Supprimer la facture ${facture.numero}`}
                libelleBouton="Supprimer la facture"
                messageSucces="Facture supprimée"
                description={
                  <>
                    La facture annulée et ses règlements (encaissement et reprise, qui
                    s&apos;équilibrent) sont effacés : le solde de caisse ne change pas. La vente{" "}
                    {facture.commandeClient.numero} repasse au statut «&nbsp;Validée&nbsp;» et pourra
                    être refacturée ou annulée. La suppression reste tracée dans le journal.
                  </>
                }
              />
            )}
          </Group>
        </Group>
      </Paper>

      {(nouveau === "1") && (
        <BandeauConfirmation
          message={`Facture ${facture.numero} émise.`}
          href={`/factures/${facture.id}/pdf`}
          titre={`Facture ${facture.numero}`}
          nomFichier={`facture-${facture.numero}`}
        />
      )}

      {facture.proformaOrigine && (
        <Paper withBorder radius="md" p="sm" style={{ backgroundColor: "var(--aei-surface-2)" }}>
          <Text size="sm">
            Établie à partir de la proforma{" "}
            <Link href={`/proformas/${facture.proformaOrigine.id}`} className="font-mono tabular-nums underline">
              {facture.proformaOrigine.numero}
            </Link>{" "}
            du {formatDate(facture.proformaOrigine.dateProforma)}.
          </Text>
        </Paper>
      )}

      <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
        <Table>
          <TableThead>
            <TableTr>
              <TableTh>Désignation</TableTh>
              <TableTh style={{ textAlign: "right" }}>Qté</TableTh>
              <TableTh style={{ textAlign: "right" }}>P.U. HT</TableTh>
              <TableTh style={{ textAlign: "right" }}>Montant HT</TableTh>
            </TableTr>
          </TableThead>
          <TableTbody>
            {facture.commandeClient.lignes.map((l) => (
              <TableTr key={l.id}>
                <TableTd>{l.designation}</TableTd>
                <TableTd className="font-mono tabular-nums" style={{ textAlign: "right" }}>{l.quantite}</TableTd>
                <TableTd className="font-mono tabular-nums" style={{ textAlign: "right" }}>
                  {formatMontant(l.prixUnitaire)}
                </TableTd>
                <TableTd className="font-mono tabular-nums" style={{ textAlign: "right" }}>
                  {formatMontant(l.montantLigne)}
                </TableTd>
              </TableTr>
            ))}
          </TableTbody>
        </Table>
        <Group gap="xl" p="sm" justify="flex-end" wrap="wrap" style={{ borderTop: "1px solid var(--aei-bordure)" }}>
          <Text size="sm" className="font-mono tabular-nums">
            Total HT : <strong>{formatMontant(facture.montantHt)}</strong>
          </Text>
          <Text size="sm" className="font-mono tabular-nums">
            {facture.exonereTva ? "TVA exonérée" : `TVA ${formatTaux(facture.tauxTva)}`} :{" "}
            <strong>{formatMontant(facture.montantTva)}</strong>
          </Text>
          <Text size="sm" className="font-mono tabular-nums">
            Total TTC : <strong>{formatMontant(facture.montantTotal)}</strong>
          </Text>
          {peutVoirImpayes && (
            <>
              <Text size="sm" className="font-mono tabular-nums">
                Réglé : <strong>{formatMontant(facture.montantRegle)}</strong>
              </Text>
              <Text size="sm" className="font-mono tabular-nums">
                Reste à payer :{" "}
                <strong className={resteAPayer > 0 ? "text-[var(--mantine-color-red-5)]" : undefined}>
                  {formatMontant(resteAPayer)}
                </strong>
              </Text>
            </>
          )}
        </Group>
      </Paper>

      {peutVoirEncaissements && (
        <div>
          <Title order={2} size="h4" mb="sm">Règlements</Title>
          <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
            <ReglementsFactureTable reglements={facture.reglements} />
          </Paper>
        </div>
      )}
    </Stack>
  );
}
