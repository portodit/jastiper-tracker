-- Add store_source column to track which store/unit was purchased from
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS store_source TEXT;
