-- Migration: Tabel hasil posting jastip (soft & hard) per hari
-- Menyimpan naskah yang sudah diposting beserta URL posting-nya.
-- Run this manually with psql or any PostgreSQL client

CREATE TABLE IF NOT EXISTS daily_task_postings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_date DATE NOT NULL,
  tone TEXT NOT NULL DEFAULT 'soft',
  url TEXT NOT NULL DEFAULT '',
  posted BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS daily_task_postings_user_date_tone_idx
  ON daily_task_postings (user_id, task_date, tone);

-- Verify
-- SELECT * FROM daily_task_postings ORDER BY task_date DESC LIMIT 10;
