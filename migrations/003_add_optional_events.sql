-- Migration: Add country, city, optional_events columns
-- Run this manually with psql or any PostgreSQL client

-- Add country and city columns
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS country TEXT;
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS city TEXT;

-- Add optional_events column (JSONB for flexible event tracking)
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS optional_events JSONB DEFAULT '[]'::jsonb;
