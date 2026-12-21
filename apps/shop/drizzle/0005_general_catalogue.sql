-- The catalogue becomes a general retail catalogue (D41).
--
-- 1. The medicines leave it for good. They were delisted in D38 (`active = false`);
--    with `sale_type` gone there is no way to tell them apart again, and keeping
--    them would mean relabelling prescription medicines as ordinary goods.
--    Their reviews, questions and price history go with them (the foreign keys
--    would otherwise refuse the delete); references from articles are cleared.
UPDATE "articles" SET "related_product_ids" = (
  SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM jsonb_array_elements("related_product_ids") x
  WHERE x #>> '{}' NOT IN (SELECT "id" FROM "products" WHERE "sale_type" <> 'non_medicine')
);--> statement-breakpoint
DELETE FROM "reviews" WHERE "product_id" IN (SELECT "id" FROM "products" WHERE "sale_type" <> 'non_medicine');--> statement-breakpoint
DELETE FROM "questions" WHERE "product_id" IN (SELECT "id" FROM "products" WHERE "sale_type" <> 'non_medicine');--> statement-breakpoint
DELETE FROM "price_history" WHERE "product_id" IN (SELECT "id" FROM "products" WHERE "sale_type" <> 'non_medicine');--> statement-breakpoint
DELETE FROM "products" WHERE "sale_type" <> 'non_medicine';--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "sale_type";--> statement-breakpoint
-- 2. Only the cold-chain flag survives; the medicine flags go.
UPDATE "products" SET "flags" = jsonb_build_object('coldChain', coalesce(("flags"->>'coldChain')::boolean, false));--> statement-breakpoint
-- 3. A category is no longer marked as a medicine category.
ALTER TABLE "categories" DROP COLUMN "is_medicine_category";--> statement-breakpoint
-- 4. A discount code applies to the whole catalogue; there is nothing to exclude.
ALTER TABLE "coupons" ALTER COLUMN "scope" SET DEFAULT 'all';--> statement-breakpoint
UPDATE "coupons" SET "scope" = 'all' WHERE "scope" <> 'all';
