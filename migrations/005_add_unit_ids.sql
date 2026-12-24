-- Add unit_ids column for multi-unit pajak items (stores up to 2 unit IDs as JSONB)
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS unit_ids JSONB;

-- Migrate existing pajak items: set unit_ids from unit_id
UPDATE cost_items SET unit_ids = jsonb_build_array(unit_id) WHERE category = 'pajak' AND unit_id IS NOT NULL;

-- Add unit_amounts column for custom per-unit division
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS unit_amounts JSONB;
