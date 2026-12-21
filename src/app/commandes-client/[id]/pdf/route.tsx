import { auth } from "@/auth";
import { db } from "@/db";
import { lireVisuelsSignature } from "@/lib/parametres";
import { can } from "@/lib/permissions";
import { CommandeClientPdf } from "@/lib/pdf/commande-client-pdf";
import {
  accesRefuse,
  introuvable,
  lireId,
  reponsePdf,
  veutTelecharger,
} from "@/lib/pdf/reponse";

export const runtime = "nodejs";

export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const commandeId = lireId(id);
  if (commandeId === null) return introuvable();

  const session = await auth();
  if (!can(session, "commandes_client:read")) return accesRefuse();

  // Le document et les visuels de signature sont lus en parallèle : un
  // aller-retour vers la base de moins avant de composer le PDF.
  const [commande, visuels] = await Promise.all([
    db.query.commandesClient.findFirst({
      where: (c, { eq }) => eq(c.id, commandeId),
      with: { client: true, lignes: { orderBy: (l, { asc }) => asc(l.id) } },
    }),
    lireVisuelsSignature(["cachet"]),
  ]);
  if (!commande) return introuvable();

  return reponsePdf(<CommandeClientPdf commande={commande} visuels={visuels} />, {
    nomFichier: `bon-livraison-${commande.numero}`,
    telecharger: veutTelecharger(requete.url),
  });
}
