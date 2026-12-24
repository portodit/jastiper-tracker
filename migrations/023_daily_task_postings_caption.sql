-- Migration: Tambah kolom caption (naskah posting yang sudah diedit user) di daily_task_postings
-- Run this manually with psql or any PostgreSQL client

ALTER TABLE daily_task_postings ADD COLUMN IF NOT EXISTS caption TEXT NOT NULL DEFAULT '';

-- Verify
-- SELECT id, tone, url, posted, caption FROM daily_task_postings ORDER BY task_date DESC LIMIT 10;
