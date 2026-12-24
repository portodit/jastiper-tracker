-- Batch lama yang dibuat lewat form web menulis nama store ("NAMA (Offline)" / "NAMA (Online)")
-- ke procurement_method, kolom yang sama dengan store_name -> tampil "NAMA (Offline) — NAMA (Offline)".
-- Disamakan dengan label metode yang dipakai Telegram bot (normalizeMethod).

-- 1) Batch lama yang belum punya store_name tapi nama store-nya ada di procurement_method.
UPDATE jastiper_batches
SET store_name = procurement_method
WHERE (store_name IS NULL OR btrim(store_name) = '')
  AND (procurement_method ILIKE '%(offline)%' OR procurement_method ILIKE '%(online)%');

-- 2) Ganti nama store di procurement_method menjadi label metode.
UPDATE jastiper_batches
SET procurement_method = CASE
      WHEN procurement_method ILIKE '%(online)%' AND procurement_method ILIKE '%(offline)%'
        THEN 'Offline + Online Store'
      WHEN procurement_method ILIKE '%(offline)%'
        THEN 'Offline Store'
      WHEN procurement_method ILIKE '%(online)%'
        THEN 'Online Store'
      ELSE procurement_method
    END
WHERE procurement_method ILIKE '%(offline)%' OR procurement_method ILIKE '%(online)%';

-- 3) Label 'kirim hp' versi form web lama -> digabung dengan toko offline/online yang dipakai.
UPDATE jastiper_batches
SET procurement_method = CASE
      WHEN store_name ILIKE '%(offline)%' AND store_name ILIKE '%(online)%'
        THEN 'Kirim HP + Offline + Online Store'
      WHEN store_name ILIKE '%(offline)%'
        THEN 'Kirim HP + Offline Store'
      WHEN store_name ILIKE '%(online)%'
        THEN 'Kirim HP + Online Store'
      ELSE 'Kirim HP'
    END
WHERE lower(btrim(procurement_method)) IN ('kirim hp', 'kirimhp');
