-- Migration: Add colors to iphone_models, fix cost calculation
-- Run this manually with psql or any PostgreSQL client

-- Add colors array column to iphone_models
ALTER TABLE iphone_models ADD COLUMN IF NOT EXISTS colors TEXT[];
ALTER TABLE iphone_models ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

-- Update existing models with colors
UPDATE iphone_models SET colors = ARRAY[
  'Black', 'White', 'Blue', 'Green', 'Pink', 'Yellow', 'Midnight', 'Starlight', 'Red', 'Purple'
] WHERE colors IS NULL;

-- Ensure cost_items.amount has correct values (check for any NULL or0 issues)
-- This is just a diagnostic - check your data manually
-- SELECT id, item_name, amount FROM cost_items WHERE amount = 0;
