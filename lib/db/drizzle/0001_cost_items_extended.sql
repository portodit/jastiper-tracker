-- Migration: Add currency, exchange_rate, original_amount, series to cost_items
-- Migration: 0001_cost_items_extended

ALTER TABLE "cost_items" ADD COLUMN "currency" text DEFAULT 'IDR' NOT NULL;
ALTER TABLE "cost_items" ADD COLUMN "exchange_rate" numeric DEFAULT 1 NOT NULL;
ALTER TABLE "cost_items" ADD COLUMN "original_amount" integer;
ALTER TABLE "cost_items" ADD COLUMN "series" text;

-- Auto-migrate existing data: rename 'Modal Unit (Stok)' to 'unit'
UPDATE "cost_items" SET "category" = 'unit' WHERE "category" = 'Modal Unit (Stok)';
UPDATE "cost_items" SET "currency" = 'IDR', "exchange_rate" = 1 WHERE "currency" IS NULL;

COMMENT ON COLUMN "cost_items"."currency" IS 'IDR, RMB, YEN, RM, SGD';
COMMENT ON COLUMN "cost_items"."exchange_rate" IS 'Exchange rate to IDR (e.g. 1600 for 1 RMB)';
COMMENT ON COLUMN "cost_items"."original_amount" IS 'Original amount in foreign currency before conversion';
COMMENT ON COLUMN "cost_items"."series" IS 'iPhone series for grouping (e.g. iPhone 13) for dus cost allocation';
