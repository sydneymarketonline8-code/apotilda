-- The prescription-era tables and order columns go, now that nothing reads or
-- writes them (D42). The demo prescription records were already replaced by
-- ordinary demo orders in D41, so these tables are empty; a store that holds no
-- prescriptions needs no table to keep them in.
--
-- `files` held uploaded prescription photos only, and `medication_list` and
-- `refill_reminders` the medication plan whose pages went in D39.
-- The health-data consent kind goes with them; existing rows of that kind, if any,
-- are deleted rather than left behind as orphan Article 9 records.
DELETE FROM "consents" WHERE "kind" IN ('health_art9', 'family_member');--> statement-breakpoint
DROP TABLE "family_members" CASCADE;--> statement-breakpoint
DROP TABLE "files" CASCADE;--> statement-breakpoint
DROP TABLE "medication_list" CASCADE;--> statement-breakpoint
DROP TABLE "prescriptions" CASCADE;--> statement-breakpoint
DROP TABLE "refill_reminders" CASCADE;--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "kind";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "family_member_id";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "copay_cents";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "copay_exempt";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "has_paper_prescription";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "original_received_at";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "second_check_by";