import Link from "next/link";
import { notFound } from "next/navigation";
import { lireId } from "@/lib/identifiant";
import { auth } from "@/auth";
import { db } from "@/db";
import { can, requirePermission } from "@/lib/permissions";
import { formatDate, formatMontant } from "@/lib/format";
import { STATUT_COMMANDE_FOURNISSEUR_BADGE } from "@/lib/statut-style";
// Sous-composants importés à plat (`TableThead`) et non en notation pointée
// (`Table.Thead`) : dans un composant serveur, `Table` n'est qu'une référence
// vers @mantine/core, et `.Thead` y désigne un export qui n'existe pas. Le
// composant vaut alors `undefined` au rendu et la page casse.
import { Badge, Button, Group, Paper, Stack, Table, TableTbody, TableTd, TableTh, TableThead, TableTr, Text, Title, ThemeIcon } from "@mantine/core";
import { AnnulationDialog } from "@/components/shared/annulation-dialog";
import { ApercuDocumentDialog } from "@/components/documents/apercu-document-dialog";
import {
  annulerCommandeFournisseur,
  recevoirCommandeFournisseur,
  validerCommandeFournisseur,
} from "../actions";
import { ShoppingCart } from "lucide-react";
import { BandeauConfirmation } from "@/components/documents/bandeau-confirmation";
import { LienRetour } from "@/components/shared/lien-retour";
import { Copy } from "lucide-react";
import { PartagerDocument } from "@/components/documents/partager-document";

const STATUT_LABEL: Record<string, string> = {
  BROUILLON: "Brouillon",
  VALIDEE: "Validée",
  RECUE: "Reçue",
  ANNULEE: "Annulée",
};

export default async function PageCommandeFournisseur({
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
  requirePermission(session, "commandes_fournisseur:read");
  const peutEcrire = can(session, "commandes_fournisseur:write");
  const peutAnnuler = can(session, "annulation:effectuer");
  const peutVoirDecaissements = can(session, "decaissements:read");

  const commande = await db.query.commandesFournisseur.findFirst({
    where: (c, { eq }) => eq(c.id, commandeId),
    with: { fournisseur: true, lignes: { orderBy: (l, { asc }) => asc(l.id) } },
  });

  if (!commande) notFound();

  return (
    <Stack gap="xl">
      <LienRetour href="/commandes-fournisseur" libelle="Bons de commande" />
      <Paper withBorder radius="lg" p="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
          <Group gap="md" wrap="nowrap" align="flex-start">
            <ThemeIcon size={52} radius="lg" variant="light" color="aei" visibleFrom="xs">
              <ShoppingCart size={26} strokeWidth={1.8} />
            </ThemeIcon>
            <div>
              <Group gap="xs">
                <Title order={1} size="h2" fw={800} className="font-mono tabular-nums">{commande.numero}</Title>
                <Badge {...STATUT_COMMANDE_FOURNISSEUR_BADGE[commande.statut]}>
                  {STATUT_LABEL[commande.statut]}
                </Badge>
              </Group>
              <Text size="sm" c="dimmed" mt={4}>
                <Link href={`/fournisseurs/${commande.fournisseur.id}`} className="hover:underline">
                  {commande.fournisseur.nom}
                </Link>{" "}
                · <span className="font-mono tabular-nums">{formatDate(commande.dateCommande)}</span>
              </Text>
            </div>
          </Group>
          <Group gap="xs" wrap="wrap">
            <ApercuDocumentDialog
              href={`/commandes-fournisseur/${commande.id}/pdf`}
              titre={`Bon de commande ${commande.numero}`}
              nomFichier={`bon-commande-${commande.numero}`}
              trigger={<Button variant="outline">Voir le bon de commande</Button>}
            />
            <PartagerDocument
              href={`/commandes-fournisseur/${commande.id}/pdf`}
              nomFichier={`bon-commande-${commande.numero}`}
              libelleDocument={`le bon de commande ${commande.numero}`}
              telephone={commande.fournisseur.telephone}
              email={commande.fournisseur.email}
            />
            {peutEcrire && (
              <Button variant="default" component={Link} href={`/commandes-fournisseur/nouvelle?depuis=${commande.id}`} leftSection={<Copy size={16} />}>
                Dupliquer
              </Button>
            )}
            {peutEcrire && commande.statut === "BROUILLON" && (
              <form action={validerCommandeFournisseur.bind(null, commande.id)}>
                <Button type="submit">Valider</Button>
              </form>
            )}
            {peutEcrire && commande.statut === "VALIDEE" && (
              <form action={recevoirCommandeFournisseur.bind(null, commande.id)}>
                <Button type="submit">Marquer reçue</Button>
              </form>
            )}
            {peutAnnuler && commande.statut !== "ANNULEE" && commande.statut !== "RECUE" && (
              <AnnulationDialog
                action={annulerCommandeFournisseur.bind(null, commande.id)}
                titre="Annuler la commande"
              />
            )}
          </Group>
        </Group>
      </Paper>

      {(nouveau === "1") && (
        <BandeauConfirmation
          message={`Bon de commande ${commande.numero} créé.`}
          href={`/commandes-fournisseur/${commande.id}/pdf`}
          titre={`Bon de commande ${commande.numero}`}
          nomFichier={`bon-commande-${commande.numero}`}
        />
      )}

      <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
        <Table>
          <TableThead>
            <TableTr>
              <TableTh>Désignation</TableTh>
              <TableTh style={{ textAlign: "right" }}>Qté</TableTh>
              <TableTh style={{ textAlign: "right" }}>Prix unitaire</TableTh>
              <TableTh style={{ textAlign: "right" }}>Montant</TableTh>
            </TableTr>
          </TableThead>
          <TableTbody>
            {commande.lignes.map((l) => (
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
        <Group justify="flex-end" gap="xl" p="sm" style={{ borderTop: "1px solid var(--aei-bordure)" }}>
          <Text size="sm" className="font-mono tabular-nums">
            Total : <strong>{formatMontant(commande.montantTotal)}</strong>
          </Text>
          {peutVoirDecaissements && (
            <Text size="sm" className="font-mono tabular-nums">
              Réglé : <strong>{formatMontant(commande.montantRegle)}</strong>
            </Text>
          )}
        </Group>
      </Paper>
    </Stack>
  );
}
