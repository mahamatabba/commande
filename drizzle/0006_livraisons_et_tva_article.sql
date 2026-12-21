ALTER TABLE "articles" ALTER COLUMN "taux_tva" SET DEFAULT 19.25;--> statement-breakpoint
ALTER TABLE "lignes_commande_client" ADD COLUMN "quantite_livree" numeric(10, 2);