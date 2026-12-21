"use client";

import { useActionState, useEffect, useState } from "react";
import { Truck } from "lucide-react";
import { notifications } from "@mantine/notifications";
import {
  Button,
  Group,
  Modal,
  NumberInput,
  Stack,
  Table,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  Text,
} from "@mantine/core";
import { formatQuantite } from "@/lib/format";
import type { EtatFormulaire } from "@/lib/action-state";

type LigneLivraison = {
  id: number;
  designation: string;
  quantite: number;
  quantiteLivree: number | null;
};

/**
 * Saisie des quantités remises au client, imprimées sur le bon de livraison
 * (colonnes « Livré » et « Non livré »). Une case vidée efface la saisie : le
 * bon laisse alors la case vide, à remplir à la main.
 */
export function SaisieLivraisonDialog({
  action,
  lignes,
}: {
  action: (prevState: EtatFormulaire, formData: FormData) => Promise<EtatFormulaire>;
  lignes: LigneLivraison[];
}) {
  const [open, setOpen] = useState(false);
  const [saisies, setSaisies] = useState<Record<number, number | null>>({});
  const [state, formAction, pending] = useActionState(action, { error: null, success: false });

  function ouvrir() {
    setSaisies(Object.fromEntries(lignes.map((l) => [l.id, l.quantiteLivree])));
    setOpen(true);
  }

  useEffect(() => {
    if (state.success) {
      setOpen(false);
      notifications.show({ message: "Livraison enregistrée", color: "green" });
    }
  }, [state]);

  const charge = JSON.stringify(lignes.map((l) => ({ id: l.id, quantiteLivree: saisies[l.id] ?? null })));
  const dejaSaisie = lignes.some((l) => l.quantiteLivree !== null);

  return (
    <>
      <Button variant="outline" leftSection={<Truck size={16} />} onClick={ouvrir}>
        {dejaSaisie ? "Modifier la livraison" : "Saisir la livraison"}
      </Button>
      <Modal opened={open} onClose={() => setOpen(false)} title="Quantités livrées" size="lg">
        <form action={formAction}>
          <input type="hidden" name="lignes" value={charge} />
          <Stack gap="md">
            <Text size="sm" c="dimmed">
              Indiquez ce qui a été remis au client. Le reste apparaît dans la colonne « Non livré » du
              bon de livraison.
            </Text>
            <Table>
              <TableThead>
                <TableTr>
                  <TableTh>Désignation</TableTh>
                  <TableTh style={{ textAlign: "right" }}>Commandé</TableTh>
                  <TableTh style={{ textAlign: "right", width: 130 }}>Livré</TableTh>
                  <TableTh style={{ textAlign: "right" }}>Non livré</TableTh>
                </TableTr>
              </TableThead>
              <TableTbody>
                {lignes.map((l) => {
                  const livree = saisies[l.id] ?? null;
                  const reste = livree === null ? null : Math.max(0, l.quantite - livree);
                  return (
                    <TableTr key={l.id}>
                      <TableTd>{l.designation}</TableTd>
                      <TableTd className="font-mono tabular-nums" style={{ textAlign: "right" }}>
                        {formatQuantite(l.quantite)}
                      </TableTd>
                      <TableTd>
                        <NumberInput
                          aria-label={`Quantité livrée — ${l.designation}`}
                          min={0}
                          max={l.quantite}
                          step={1}
                          decimalScale={2}
                          decimalSeparator=","
                          clampBehavior="strict"
                          value={livree ?? ""}
                          onChange={(v) =>
                            setSaisies((s) => ({ ...s, [l.id]: v === "" || v === null ? null : Number(v) }))
                          }
                          placeholder="—"
                        />
                      </TableTd>
                      <TableTd className="font-mono tabular-nums" style={{ textAlign: "right" }}>
                        {reste === null ? "—" : formatQuantite(reste)}
                      </TableTd>
                    </TableTr>
                  );
                })}
              </TableTbody>
            </Table>
            {state.error && (
              <Text c="red" size="sm">
                {state.error}
              </Text>
            )}
            <Group justify="space-between">
              <Button
                variant="subtle"
                onClick={() => setSaisies(Object.fromEntries(lignes.map((l) => [l.id, l.quantite])))}
              >
                Tout livré
              </Button>
              <Button type="submit" loading={pending}>
                Enregistrer
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </>
  );
}
