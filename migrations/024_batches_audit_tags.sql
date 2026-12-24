-- Migration: Tag audit pada jastiper_batches (dibuat oleh / diupdate oleh akun mana)
-- Run this manually with psql or any PostgreSQL client

ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS updated_by TEXT;

-- Verify
-- SELECT id, batch_code, created_by, updated_by FROM jastiper_batches ORDER BY id DESC LIMIT 10;
