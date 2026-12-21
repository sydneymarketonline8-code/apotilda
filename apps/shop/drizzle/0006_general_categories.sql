-- The category tree becomes a placeholder retail tree (D43). The pharmacy tree named
-- indications ("Schmerzmittel", "Allergie", …), which cannot describe a general store;
-- the new slugs are generic and meant to be renamed once the real tree is known.
--
-- Categories are keyed by their full path and products reference them, so the new rows
-- are inserted first, the products moved, and only then are the old rows removed.
INSERT INTO "categories" ("slug", "parent_slug", "name", "sort", "intro", "guide_text", "faq")
VALUES
  ('sortiment', NULL, 'Sortiment', 0, 'Unser gesamtes Sortiment. Platzhalter-Sortiment: Alle Artikel sind erfunden und dienen nur dem Test.', 'Achten Sie bei der Auswahl auf die Packungsgröße und den Grundpreis. Kühlpflichtige Artikel versenden wir nur mit Kühlversand.', '[{"q":"Wie lange dauert der Versand?","a":"In der Regel versenden wir innerhalb von zwei Werktagen nach der Bestätigung Ihrer Bestellung."},{"q":"Wofür brauchen Sie meine Telefonnummer?","a":"Nur für Rückfragen zu Ihrer Bestellung. Die Angabe ist freiwillig."}]'::jsonb),
  ('sortiment/haushalt', 'sortiment', 'Haushalt', 0, 'Haushalt: Produkte aus unserem Sortiment.', '', '[]'::jsonb),
  ('sortiment/koerperpflege', 'sortiment', 'Körperpflege', 1, 'Körperpflege: Produkte aus unserem Sortiment.', '', '[]'::jsonb),
  ('sortiment/technik', 'sortiment', 'Technik & Geräte', 2, 'Technik & Geräte: Produkte aus unserem Sortiment.', '', '[]'::jsonb),
  ('sortiment/freizeit', 'sortiment', 'Freizeit & Reise', 3, 'Freizeit & Reise: Produkte aus unserem Sortiment.', '', '[]'::jsonb),
  ('sortiment/lebensmittel', 'sortiment', 'Lebensmittel & Getränke', 4, 'Lebensmittel & Getränke: Produkte aus unserem Sortiment.', '', '[]'::jsonb),
  ('sortiment/sonstiges', 'sortiment', 'Sonstiges', 5, 'Sonstiges: Produkte aus unserem Sortiment.', '', '[]'::jsonb)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
-- Move the surviving placeholder articles to the matching new category.
UPDATE "products" SET "category_slug" = 'sortiment/lebensmittel' WHERE "category_slug" = 'arzneimittel-gesundheit/magen-darm-verdauung';--> statement-breakpoint
UPDATE "products" SET "category_slug" = 'sortiment/koerperpflege' WHERE "category_slug" = 'arzneimittel-gesundheit/augen-ohren';--> statement-breakpoint
UPDATE "products" SET "category_slug" = 'sortiment/technik' WHERE "category_slug" IN ('arzneimittel-gesundheit/diabetes', 'arzneimittel-gesundheit/herz-kreislauf');--> statement-breakpoint
UPDATE "products" SET "category_slug" = 'sortiment/freizeit' WHERE "category_slug" = 'arzneimittel-gesundheit/haus-reiseapotheke';--> statement-breakpoint
-- Anything still pointing at a pharmacy category (a CSV import, for example) lands in Sonstiges.
UPDATE "products" SET "category_slug" = 'sortiment/sonstiges' WHERE "category_slug" LIKE 'arzneimittel-gesundheit%';--> statement-breakpoint
DELETE FROM "categories" WHERE "slug" LIKE 'arzneimittel-gesundheit%';--> statement-breakpoint
-- Links in editorial content that pointed into the old tree.
UPDATE "hero_slides" SET "href" = '/sortiment' WHERE "href" LIKE '/arzneimittel-gesundheit%';--> statement-breakpoint
UPDATE "campaigns" SET "href" = '/sortiment' WHERE "href" LIKE '/arzneimittel-gesundheit%';--> statement-breakpoint
-- The health article types go with the health content (D43); the placeholders are re-seeded.
DELETE FROM "articles" WHERE "type" IN ('krankheiten', 'symptome', 'wirkstoffe');
