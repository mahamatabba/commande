import { Settings } from "lucide-react";
import { Alert, SimpleGrid, Stack } from "@mantine/core";
import { auth } from "@/auth";
import { requirePermission } from "@/lib/permissions";
import { lireVisuelsSignature } from "@/lib/parametres";
import { EnTetePage } from "@/components/shared/en-tete-page";
import { VisuelSignatureCard } from "@/components/parametres/visuel-signature-card";

export default async function PageParametres() {
  const session = await auth();
  requirePermission(session, "utilisateurs:gerer");

  const visuels = await lireVisuelsSignature();

  return (
    <Stack gap="lg">
      <EnTetePage
        icone={Settings}
        couleur="gray"
        titre="Paramètres"
        description="Cachet et signatures imprimés sur les factures, proformas et bons."
      />

      <Alert color="brand" variant="light">
        Chaque document est signé par le service qui l&apos;émet, dans la zone «&nbsp;Pour
        ABDELDJELIL ETUDE INFORMATIQUE&nbsp;» : les factures proforma par la{" "}
        <strong>Direction commerciale</strong>, les factures définitives par la{" "}
        <strong>Comptabilité</strong>. Le cachet de l&apos;entreprise est apposé sur tous les
        documents, la signature du service par-dessus. Pour un rendu net, utilisez des PNG à fond
        transparent, recadrés au plus près du tracé.
      </Alert>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        <VisuelSignatureCard
          cle="cachet"
          titre="Cachet de l'entreprise"
          description="Tampon AEI, scanné ou photographié. Apposé sur tous les documents."
          imageActuelle={visuels.cachet}
        />
        <VisuelSignatureCard
          cle="signature_commerciale"
          titre="Signature — Direction commerciale"
          description="Imprimée sur les factures proforma."
          imageActuelle={visuels.signature_commerciale}
        />
        <VisuelSignatureCard
          cle="signature_comptabilite"
          titre="Signature — Comptabilité"
          description="Imprimée sur les factures définitives."
          imageActuelle={visuels.signature_comptabilite}
        />
      </SimpleGrid>
    </Stack>
  );
}
