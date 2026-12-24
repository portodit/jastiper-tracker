-- 015: Kawan jastiper
-- Orang yang ikut traveling bersama jastiper. Datanya dimiliki per jastiper
-- (profile_id) supaya nama kawan milik satu jastiper tidak bisa dipakai
-- di batch jastiper lain.

CREATE TABLE IF NOT EXISTS jastiper_companions (
  id serial PRIMARY KEY,
  profile_id integer NOT NULL REFERENCES jastiper_profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Satu nama hanya boleh ada sekali per jastiper (case/spasi diabaikan)
CREATE UNIQUE INDEX IF NOT EXISTS jastiper_companions_profile_name_key
  ON jastiper_companions (profile_id, lower(btrim(name)));

CREATE INDEX IF NOT EXISTS jastiper_companions_profile_idx
  ON jastiper_companions (profile_id);

-- Kawan yang ikut di batch tertentu
CREATE TABLE IF NOT EXISTS batch_companions (
  batch_id integer NOT NULL REFERENCES jastiper_batches(id) ON DELETE CASCADE,
  companion_id integer NOT NULL REFERENCES jastiper_companions(id) ON DELETE CASCADE,
  PRIMARY KEY (batch_id, companion_id)
);

-- Pemilik unit: NULL = unit milik jastiper itu sendiri
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS companion_id integer
  REFERENCES jastiper_companions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cost_items_companion_idx ON cost_items (companion_id);
