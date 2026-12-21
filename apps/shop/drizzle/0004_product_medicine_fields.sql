-- The medicine attributes leave the catalogue with the move to general retail (D40).
-- The search trigger reads two of them, so it is redefined before the columns go.
CREATE OR REPLACE FUNCTION products_search_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('german', coalesce(NEW.name, '')), 'A') ||
    setweight(to_tsvector('german', coalesce(NEW.brand_slug, '') || ' ' || coalesce(NEW.manufacturer, '')), 'B') ||
    setweight(to_tsvector('german', coalesce(NEW.pack_label, '')), 'C') ||
    setweight(to_tsvector('german', coalesce(NEW.description, '')), 'D');
  RETURN NEW;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "dosage_form";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "active_ingredients";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "dosage";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "contraindications";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "warnings";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "mandatory_info";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "leaflet_path";--> statement-breakpoint
-- The AVP reference price belonged to medicines; the general catalogue only knows the UVP (D40).
UPDATE "products" SET "reference_price_type" = 'UVP' WHERE "reference_price_type" = 'AVP';
