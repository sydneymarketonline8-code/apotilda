-- Full-text search (German stemming), typo tolerance (trigram) and accent-insensitive matching.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "search_vector" tsvector;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION products_search_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('german', coalesce(NEW.name, '')), 'A') ||
    setweight(to_tsvector('german', coalesce((SELECT string_agg(x->>'name', ' ') FROM jsonb_array_elements(NEW.active_ingredients) x), '')), 'A') ||
    setweight(to_tsvector('german', coalesce(NEW.brand_slug, '') || ' ' || coalesce(NEW.manufacturer, '')), 'B') ||
    setweight(to_tsvector('german', coalesce(NEW.dosage_form, '') || ' ' || coalesce(NEW.pack_label, '')), 'C') ||
    setweight(to_tsvector('german', coalesce(NEW.description, '')), 'D');
  RETURN NEW;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER products_search_trg BEFORE INSERT OR UPDATE ON "products" FOR EACH ROW EXECUTE FUNCTION products_search_update();
--> statement-breakpoint
CREATE INDEX "products_search_idx" ON "products" USING gin ("search_vector");
--> statement-breakpoint
CREATE INDEX "products_name_trgm_idx" ON "products" USING gin (lower("name") gin_trgm_ops);
--> statement-breakpoint
CREATE TABLE "search_lexicon" ("term" text PRIMARY KEY);
--> statement-breakpoint
CREATE INDEX "search_lexicon_trgm_idx" ON "search_lexicon" USING gin ("term" gin_trgm_ops);
