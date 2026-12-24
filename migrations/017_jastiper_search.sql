-- 017: modul Pencarian Jastiper (settings per user + daftar posting target)

CREATE TABLE IF NOT EXISTS jastiper_search_settings (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wa_number text NOT NULL DEFAULT '',
  delay_min_sec integer NOT NULL DEFAULT 30,
  delay_max_sec integer NOT NULL DEFAULT 60,
  target_comments integer NOT NULL DEFAULT 20,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS jastiper_search_settings_user_idx
  ON jastiper_search_settings (user_id);

CREATE TABLE IF NOT EXISTS jastiper_search_posts (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform text NOT NULL DEFAULT 'threads',
  url text NOT NULL DEFAULT '',
  author text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  saved boolean NOT NULL DEFAULT false,
  comment_text text NOT NULL DEFAULT '',
  comment_tone text NOT NULL DEFAULT 'soft',
  commented_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS jastiper_search_posts_user_idx
  ON jastiper_search_posts (user_id);
