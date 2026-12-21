import { auth } from "@/auth";
import { db } from "@/db";
import { lireVisuelsSignature } from "@/lib/parametres";
import { can } from "@/lib/permissions";
import { FacturePdf } from "@/lib/pdf/facture-pdf";
import {
  accesRefuse,
  introuvable,
  lireId,
  reponsePdf,
  veutTelecharger,
} from "@/lib/pdf/reponse";

// Le rendu PDF s'appuie sur des API Node : la route ne peut pas tourner sur
// l'exécution Edge.
export const runtime = "nodejs";

export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const factureId = lireId(id);
  if (factureId === null) return introuvable();

  const session = await auth();
  if (!can(session, "factures:read")) return accesRefuse();

  // Le document et les visuels de signature sont lus en parallèle : un
  // aller-retour vers la base de moins avant de composer le PDF.
  const [facture, visuels] = await Promise.all([
    db.query.factures.findFirst({
      where: (f, { eq }) => eq(f.id, factureId),
      with: { client: true, commandeClient: { with: { lignes: { orderBy: (l, { asc }) => asc(l.id) } } } },
    }),
    lireVisuelsSignature(["cachet", "signature_comptabilite"]),
  ]);
  if (!facture) return introuvable();

  return reponsePdf(<FacturePdf facture={facture} visuels={visuels} />, {
    nomFichier: `facture-${facture.numero}`,
    telecharger: veutTelecharger(requete.url),
  });
}
