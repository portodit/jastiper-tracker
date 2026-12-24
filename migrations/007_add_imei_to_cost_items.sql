-- Migration: Add imei column to cost_items
-- Run this manually with psql or any PostgreSQL client

ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS imei TEXT;
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS color TEXT;

-- Verify
-- SELECT id, item_name, imei, color FROM cost_items LIMIT 10;
