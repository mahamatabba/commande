import Link from "next/link";
import { notFound } from "next/navigation";
import { lireId } from "@/lib/identifiant";
import { auth } from "@/auth";
import { db } from "@/db";
import { can, requirePermission } from "@/lib/permissions";
import { formatDate, formatMontant, formatQuantite } from "@/lib/format";
import {
  MODE_REGLEMENT_LABEL,
  STATUT_COMMANDE_CLIENT_LABEL,
  STATUT_PROFORMA_LABEL,
  libelle,
} from "@/lib/libelles";
import { STATUT_COMMANDE_CLIENT_BADGE } from "@/lib/statut-style";
// Sous-composants importés à plat (`TableThead`) et non en notation pointée
// (`Table.Thead`) : dans un composant serveur, `Table` n'est qu'une référence
// vers @mantine/core, et `.Thead` y désigne un export qui n'existe pas. Le
// composant vaut alors `undefined` au rendu et la page casse.
import { Badge, Button, Group, Paper, Stack, Table, TableTbody, TableTd, TableTh, TableThead, TableTr, Text, Title, ThemeIcon } from "@mantine/core";
import { AnnulationDialog } from "@/components/shared/annulation-dialog";
import { CorrectionModeReglementDialog } from "@/components/commandes/correction-mode-reglement-dialog";
import { ApercuDocumentDialog } from "@/components/documents/apercu-document-dialog";
import { annulerCommandeClient, corrigerCommandeClient, enregistrerLivraison, validerCommandeClient } from "../actions";
import { SaisieLivraisonDialog } from "@/components/commandes/saisie-livraison-dialog";
import { ShoppingBag } from "lucide-react";
import { BandeauConfirmation } from "@/components/documents/bandeau-confirmation";
import { LienRetour } from "@/components/shared/lien-retour";
import { Copy } from "lucide-react";
import { PartagerDocument } from "@/components/documents/partager-document";

function nomAffiche(c: { nom: string; prenom: string | null; raisonSociale: string | null }) {
  if (c.raisonSociale) return c.raisonSociale;
  return c.prenom ? `${c.nom} ${c.prenom}` : c.nom;
}

export default async function PageCommandeClient({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nouveau?: string }>;
}) {
  const { id } = await params;
  const { nouveau } = await searchParams;
  const commandeId = lireId(id);
  // Une URL malformée (« /…/abc ») donne une page 404, pas une erreur SQL.
  if (commandeId === null) notFound();
  const session = await auth();
  requirePermission(session, "commandes_client:read");
  const peutEcrire = can(session, "commandes_client:write");
  const peutAnnuler = can(session, "annulation:effectuer");
  const peutFacturer = can(session, "factures:emettre");
  const peutCorriger = can(session, "commandes_client:corriger");

  const commande = await db.query.commandesClient.findFirst({
    where: (c, { eq }) => eq(c.id, commandeId),
    with: {
      client: true,
      lignes: { orderBy: (l, { asc }) => asc(l.id) },
      proformas: { orderBy: (p, { desc }) => desc(p.dateProforma) },
    },
  });

  if (!commande) notFound();

  const proformaEnCours = commande.proformas.find((p) => p.statut === "EMISE");
  const livraisonSaisie = commande.lignes.some((l) => l.quantiteLivree !== null);

  return (
    <Stack gap="xl">
      <LienRetour href="/commandes-client" libelle="Ventes" />
      <Paper withBorder radius="lg" p="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
          <Group gap="md" wrap="nowrap" align="flex-start">
            <ThemeIcon size={52} radius="lg" variant="light" color="brand" visibleFrom="xs">
              <ShoppingBag size={26} strokeWidth={1.8} />
            </ThemeIcon>
            <div>
              <Group gap="xs">
                <Title order={1} size="h2" fw={800} className="font-mono tabular-nums">{commande.numero}</Title>
                <Badge {...STATUT_COMMANDE_CLIENT_BADGE[commande.statut]}>
                  {libelle(STATUT_COMMANDE_CLIENT_LABEL, commande.statut)}
                </Badge>
              </Group>
              <Text size="sm" c="dimmed" mt={4}>
                <Link href={`/clients/${commande.client.id}`} className="hover:underline">
                  {nomAffiche(commande.client)}
                </Link>{" "}
                · <span className="font-mono tabular-nums">{formatDate(commande.dateCommande)}</span> ·{" "}
                {libelle(MODE_REGLEMENT_LABEL, commande.modeReglement)}
              </Text>
            </div>
          </Group>
          <Group gap="xs" wrap="wrap">
            <ApercuDocumentDialog
              href={`/commandes-client/${commande.id}/pdf`}
              titre={`Bon de livraison ${commande.numero}`}
              nomFichier={`bon-livraison-${commande.numero}`}
              trigger={<Button variant="outline">Voir le bon de livraison</Button>}
            />
            <PartagerDocument
              href={`/commandes-client/${commande.id}/pdf`}
              nomFichier={`bon-livraison-${commande.numero}`}
              libelleDocument={`le bon de livraison ${commande.numero}`}
              telephone={commande.client.telephone}
              email={commande.client.email}
            />
            {peutEcrire && (
              <Button variant="default" component={Link} href={`/commandes-client/nouvelle?depuis=${commande.id}`} leftSection={<Copy size={16} />}>
                Dupliquer
              </Button>
            )}
            {peutEcrire && (commande.statut === "VALIDEE" || commande.statut === "FACTUREE") && (
              <SaisieLivraisonDialog
                action={enregistrerLivraison.bind(null, commande.id)}
                lignes={commande.lignes.map((l) => ({
                  id: l.id,
                  designation: l.designation,
                  quantite: l.quantite,
                  quantiteLivree: l.quantiteLivree,
                }))}
              />
            )}
            {peutEcrire && commande.statut === "BROUILLON" && (
              <form action={validerCommandeClient.bind(null, commande.id)}>
                <Button type="submit">Valider</Button>
              </form>
            )}
            {peutFacturer && commande.statut === "VALIDEE" && !proformaEnCours && (
              <Button variant="outline" component={Link} href={`/proformas/nouvelle?commandeClientId=${commande.id}`}>
                Établir une proforma
              </Button>
            )}
            {peutFacturer && commande.statut === "VALIDEE" && (
              <Button component={Link} href={`/factures/nouvelle?commandeClientId=${commande.id}`}>
                Émettre la facture
              </Button>
            )}
            {peutCorriger && commande.statut !== "ANNULEE" && (
              <CorrectionModeReglementDialog
                action={corrigerCommandeClient.bind(null, commande.id)}
                modeReglementActuel={commande.modeReglement}
              />
            )}
            {peutAnnuler && commande.statut !== "ANNULEE" && commande.statut !== "FACTUREE" && (
              <AnnulationDialog
                action={annulerCommandeClient.bind(null, commande.id)}
                titre="Annuler la commande"
              />
            )}
          </Group>
        </Group>
      </Paper>

      {(nouveau === "1") && (
        <BandeauConfirmation
          message={`Vente ${commande.numero} enregistrée.`}
          href={`/commandes-client/${commande.id}/pdf`}
          titre={`Bon de livraison ${commande.numero}`}
          nomFichier={`bon-livraison-${commande.numero}`}
        />
      )}

      {commande.proformas.length > 0 && (
        <Paper withBorder radius="md" p="sm" style={{ backgroundColor: "var(--aei-surface-2)" }}>
          <Text size="sm">
            <span className="font-medium">Proformas établies :</span>{" "}
            {commande.proformas.map((p, i) => (
              <span key={p.id}>
                {i > 0 && " · "}
                <Link href={`/proformas/${p.id}`} className="font-mono tabular-nums underline">
                  {p.numero}
                </Link>{" "}
                ({libelle(STATUT_PROFORMA_LABEL, p.statut).toLowerCase()})
              </span>
            ))}
          </Text>
        </Paper>
      )}

      <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
        <Table>
          <TableThead>
            <TableTr>
              <TableTh>Désignation</TableTh>
              <TableTh style={{ textAlign: "right" }}>Qté</TableTh>
              {livraisonSaisie && <TableTh style={{ textAlign: "right" }}>Livré</TableTh>}
              <TableTh style={{ textAlign: "right" }}>Prix unitaire</TableTh>
              <TableTh style={{ textAlign: "right" }}>Montant</TableTh>
            </TableTr>
          </TableThead>
          <TableTbody>
            {commande.lignes.map((l) => (
              <TableTr key={l.id}>
                <TableTd>{l.designation}</TableTd>
                <TableTd className="font-mono tabular-nums" style={{ textAlign: "right" }}>{formatQuantite(l.quantite)}</TableTd>
                {livraisonSaisie && (
                  <TableTd
                    className="font-mono tabular-nums"
                    style={{ textAlign: "right" }}
                    c={l.quantiteLivree !== null && l.quantiteLivree < l.quantite ? "orange.8" : undefined}
                  >
                    {l.quantiteLivree === null ? "—" : formatQuantite(l.quantiteLivree)}
                  </TableTd>
                )}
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
        <Group justify="flex-end" p="sm" style={{ borderTop: "1px solid var(--aei-bordure)" }}>
          <Text size="sm" className="font-mono tabular-nums">
            Total : <strong>{formatMontant(commande.montantTotal)}</strong>
          </Text>
        </Group>
      </Paper>
    </Stack>
  );
}
