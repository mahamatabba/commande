import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STATUTS_FACTURE,
  bornerDebut,
  bornerFin,
  lirePage,
  lireStatut,
} from "./filtres";

test("la borne « Du » commence à minuit, heure du Tchad, le jour demandé", () => {
  const debut = bornerDebut("2026-09-13");
  assert.ok(debut);
  // Minuit à N'Djaména (UTC+1) = 23 h UTC la veille.
  assert.equal(debut.toISOString(), "2026-09-12T23:00:00.000Z");
});

test("la borne « Au » couvre la journée entière, sinon les documents du jour disparaissent", () => {
  const fin = bornerFin("2026-09-13");
  assert.ok(fin);
  assert.equal(fin.toISOString(), "2026-09-13T22:59:59.999Z");
});

test("un document saisi au jour J (minuit UTC) tombe bien dans le filtre du jour J", () => {
  const saisie = new Date("2026-01-01");
  const debut = bornerDebut("2026-01-01");
  const fin = bornerFin("2026-01-01");
  assert.ok(debut && fin);
  assert.ok(saisie >= debut && saisie <= fin);
});

test("une valeur qui n'est pas une date est ignorée, pas transmise à la base", () => {
  assert.equal(bornerDebut(undefined), undefined);
  assert.equal(bornerDebut(""), undefined);
  assert.equal(bornerDebut("13/09/2026"), undefined);
  assert.equal(bornerFin("hier"), undefined);
  assert.equal(bornerFin("2026-09"), undefined);
});

test("une date hors calendrier est refusée au lieu de glisser sur un autre mois", () => {
  assert.equal(bornerDebut("2026-13-01"), undefined);
  assert.equal(bornerDebut("2026-02-30"), undefined);
  assert.equal(bornerFin("2026-00-10"), undefined);
});

test("seul un statut connu est retenu", () => {
  assert.equal(lireStatut("SOLDEE", STATUTS_FACTURE), "SOLDEE");
  assert.equal(lireStatut("PAYEE", STATUTS_FACTURE), undefined);
  assert.equal(lireStatut("soldee", STATUTS_FACTURE), undefined);
  assert.equal(lireStatut(undefined, STATUTS_FACTURE), undefined);
  assert.equal(lireStatut("", STATUTS_FACTURE), undefined);
});

test("le numéro de page retombe toujours sur 1 quand la valeur est absurde", () => {
  assert.equal(lirePage("3"), 3);
  assert.equal(lirePage(undefined), 1);
  assert.equal(lirePage("0"), 1);
  assert.equal(lirePage("-2"), 1);
  assert.equal(lirePage("2.5"), 1);
  assert.equal(lirePage("abc"), 1);
});
