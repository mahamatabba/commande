import { auth } from "@/auth";
import { db } from "@/db";
import { lireVisuelsSignature } from "@/lib/parametres";
import { can } from "@/lib/permissions";
import { ProformaPdf } from "@/lib/pdf/proforma-pdf";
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
  const proformaId = lireId(id);
  if (proformaId === null) return introuvable();

  const session = await auth();
  if (!can(session, "factures:read")) return accesRefuse();

  // Le document et les visuels de signature sont lus en parallèle : un
  // aller-retour vers la base de moins avant de composer le PDF.
  const [proforma, visuels] = await Promise.all([
    db.query.proformas.findFirst({
      where: (p, { eq }) => eq(p.id, proformaId),
      with: { client: true, commandeClient: { with: { lignes: { orderBy: (l, { asc }) => asc(l.id) } } } },
    }),
    lireVisuelsSignature(["cachet", "signature_commerciale"]),
  ]);
  if (!proforma) return introuvable();

  return reponsePdf(<ProformaPdf proforma={proforma} visuels={visuels} />, {
    nomFichier: `proforma-${proforma.numero}`,
    telecharger: veutTelecharger(requete.url),
  });
}
