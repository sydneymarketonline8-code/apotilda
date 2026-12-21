-- Orders of a general retail store (D41).
--
-- 1. Orders still sitting in a pharmaceutical review state move to "eingereicht",
--    the state the new machine starts in; otherwise they would be stuck with no
--    transition out. Stored history in `order_events` is left untouched and is
--    rendered through `statusLabel()`, which still names the old states.
UPDATE "orders" SET "status" = 'eingereicht' WHERE "status" IN ('in_pruefung', 'original_ausstehend');--> statement-breakpoint
UPDATE "orders" SET "status" = 'storniert' WHERE "status" = 'abgelaufen';--> statement-breakpoint
-- 2. "Contains a medicine" no longer means anything.
ALTER TABLE "orders" DROP COLUMN "contains_medicine";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "contains_rx";--> statement-breakpoint
-- 3. The item snapshot keeps `sale_type` and `active_ingredients` for orders
--    placed before this change — order history must survive — but new items no
--    longer carry them, so the column stops being mandatory.
ALTER TABLE "order_items" ALTER COLUMN "sale_type" DROP NOT NULL;--> statement-breakpoint
-- 4. Only the cold-chain flag survives on new items; old snapshots are narrowed too.
UPDATE "order_items" SET "flags" = jsonb_build_object('coldChain', coalesce(("flags"->>'coldChain')::boolean, false));
