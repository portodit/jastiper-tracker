-- Migration: username Threads per jastiper + master data nama store/seller
-- Run manually with psql atau PostgreSQL client apa pun.

-- Username Threads pada profil jastiper
ALTER TABLE jastiper_profiles ADD COLUMN IF NOT EXISTS threads_username TEXT;

-- Master data nama store/seller (offline store, online store, pengirim kirim HP)
CREATE TABLE IF NOT EXISTS master_stores (
  id SERIAL PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'offline',
  country TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Buang nilai yang sudah terduplikasi (seller sama, beda kapitalisasi/tanda baca)
DELETE FROM master_stores a USING master_stores b
WHERE a.id > b.id
  AND a.type = b.type
  AND lower(regexp_replace(btrim(a.name), '[.,\- ]+$', '')) = lower(regexp_replace(btrim(b.name), '[.,\- ]+$', ''));

-- Satu seller hanya boleh punya satu nilai per tipe (case-insensitive)
DROP INDEX IF EXISTS master_stores_type_name_unique;
CREATE UNIQUE INDEX master_stores_type_name_unique
  ON master_stores (type, lower(regexp_replace(btrim(name), '[.,\- ]+$', '')));

-- Pengirim default untuk metode Kirim HP
INSERT INTO master_stores (name, type) VALUES
  ('Isna - Nanjing', 'sent_hp'),
  ('Alika - Guangzhou', 'sent_hp')
ON CONFLICT DO NOTHING;
