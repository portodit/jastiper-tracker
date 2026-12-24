-- Migration: Add note column to cost_items (catatan per unit / item biaya)
-- Run this manually with psql or any PostgreSQL client

ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS note TEXT;

-- Verify
-- SELECT id, item_name, note FROM cost_items WHERE note IS NOT NULL LIMIT 10;
