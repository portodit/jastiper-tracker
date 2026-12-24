-- 016: role user (admin / officer)
-- Role diperlakukan sebagai label, bukan pembatas akses menu.

ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'officer';

-- Owner app jadi admin
UPDATE users SET role = 'admin' WHERE email = 'bliaditdev@gmail.com';
