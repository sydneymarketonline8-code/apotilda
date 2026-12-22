ALTER TABLE "products" ADD COLUMN "extra_image_urls" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
-- Two categories replace the six placeholders (D55): "Pharma" and "Other products".
-- Products are not deleted, they are moved; the five categories that go are empty
-- by then. The root category "sortiment" stays: it is the range landing page.
INSERT INTO "categories" ("slug", "parent_slug", "name", "sort", "intro", "guide_text", "faq")
VALUES
  ('sortiment/pharma', 'sortiment', 'Pharma', 0, 'Pharmacy articles from our range.', '', '[]'::jsonb),
  ('sortiment/sonstiges', 'sortiment', 'Other products', 1, 'Everything else from our range.', '', '[]'::jsonb)
ON CONFLICT ("slug") DO UPDATE SET "name" = EXCLUDED."name", "sort" = EXCLUDED."sort", "parent_slug" = EXCLUDED."parent_slug";--> statement-breakpoint
UPDATE "products" SET "category_slug" = 'sortiment/sonstiges'
WHERE "category_slug" NOT IN ('sortiment/pharma', 'sortiment/sonstiges');--> statement-breakpoint
-- Anything that linked to a category page that is about to disappear points at the range instead.
UPDATE "campaigns" SET "href" = '/sortiment'
WHERE "href" LIKE '/sortiment/%' AND "href" NOT IN ('/sortiment/pharma', '/sortiment/sonstiges');--> statement-breakpoint
UPDATE "hero_slides" SET "href" = '/sortiment'
WHERE "href" LIKE '/sortiment/%' AND "href" NOT IN ('/sortiment/pharma', '/sortiment/sonstiges');--> statement-breakpoint
DELETE FROM "categories"
WHERE "parent_slug" IS NOT NULL AND "slug" NOT IN ('sortiment/pharma', 'sortiment/sonstiges');
