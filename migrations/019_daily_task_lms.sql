-- 019: alur jastip 6 tahap (LMS) — tahap 6 Penutupan Transaksi, catatan kendala & rencana besok

ALTER TABLE daily_task_settings
  ADD COLUMN IF NOT EXISTS blockers text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS next_plan text NOT NULL DEFAULT '';

-- Ganti nama tahap pada template (bukan 5 tahap lama, tapi 6 tahap baru)
UPDATE daily_task_templates SET stage_title = 'Pencarian Jastiper'       WHERE stage = 1;
UPDATE daily_task_templates SET stage_title = 'Verifikasi dan Kesepakatan' WHERE stage = 2;
UPDATE daily_task_templates SET stage_title = 'Pemesanan dan Pemantauan'  WHERE stage = 3;
UPDATE daily_task_templates SET stage_title = 'Penerimaan dan Pemeriksaan' WHERE stage = 4;
UPDATE daily_task_templates SET stage_title = 'Penjualan'                 WHERE stage = 5;

-- Samakan istilah sub task dengan bahasa tahap baru
UPDATE daily_task_templates SET title = 'Hubungi calon jastiper'            WHERE stage = 1 AND title = 'DM prospek';
UPDATE daily_task_templates SET title = 'Sepakati imbalan, uang muka, dan risiko' WHERE stage = 2 AND title = 'Sepakati fee, DP, dan risiko';
UPDATE daily_task_templates SET title = 'Tentukan unit & transfer dana'    WHERE stage = 3 AND title = 'Tentukan unit & transfer';
UPDATE daily_task_templates SET title = 'Periksa kondisi fisik, IMEI, baterai, registrasi' WHERE stage = 4 AND title = 'QC fisik unit';
UPDATE daily_task_templates SET title = 'Lunasi imbalan jastiper'          WHERE stage = 4 AND title = 'Pelunasan fee';
UPDATE daily_task_templates SET title = 'Catat unit masuk stok'            WHERE stage = 4 AND title = 'Masukkan ke stok';
UPDATE daily_task_templates SET title = 'Tawarkan ke pelanggan bisnis (B2B)' WHERE stage = 5 AND title = 'Tawarkan ke B2B';
UPDATE daily_task_templates SET title = 'Tawarkan ke pelanggan perorangan (B2C)' WHERE stage = 5 AND title = 'Tawarkan ke B2C';
UPDATE daily_task_templates SET title = 'Terbitkan faktur & kirim unit'     WHERE stage = 5 AND title = 'Invoice & kirim unit';
UPDATE daily_task_templates SET title = 'Pelunasan pembayaran'              WHERE stage = 5 AND title = 'Pelunasan & rekap';

-- Tahap 6 — Penutupan Transaksi
INSERT INTO daily_task_templates (stage, stage_title, title, detail, steps, sort_order)
VALUES
(6, 'Penutupan Transaksi', 'Susun modal & biaya per unit',
 'Hitung total modal dan biaya per unit yang terjual: harga beli unit, ongkos kirim, imbalan jastiper, dan biaya lain.',
 '["Catat harga beli unit (harga yang dibayar ke jastiper)", "Catat ongkos kirim dan biaya kirim ke pembeli", "Catat imbalan jastiper (fee) yang dibayar", "Tambah semua jadi total modal + biaya per unit"]'::jsonb, 16),
(6, 'Penutupan Transaksi', 'Tentukan harga jual & margin',
 'Tentukan harga jual unit dari total biaya, lalu hitung margin per unit.',
 '["Tentukan harga jual B2B dan B2C per unit", "Kurangi total biaya + modal dari harga jual", "Catat margin rupiah per unit", "Tandai unit yang marginnya tipis untuk ditawar ulang"]'::jsonb, 17),
(6, 'Penutupan Transaksi', 'Rekap laba harian',
 'Rekap seluruh laba penjualan hari ini agar tercatat dan bisa jadi bahan penilaian kinerja.',
 '["Jumlahkan omzet penjualan hari ini", "Jumlahkan total modal + biaya hari ini", "Hitung laba bersih hari ini", "Catat rekap laba di laporan harian"]'::jsonb, 18);

-- Samakan juga data task harian yang sudah ada
UPDATE daily_tasks SET stage_title = 'Pencarian Jastiper'        WHERE stage = 1;
UPDATE daily_tasks SET stage_title = 'Verifikasi dan Kesepakatan' WHERE stage = 2;
UPDATE daily_tasks SET stage_title = 'Pemesanan dan Pemantauan'   WHERE stage = 3;
UPDATE daily_tasks SET stage_title = 'Penerimaan dan Pemeriksaan' WHERE stage = 4;
UPDATE daily_tasks SET stage_title = 'Penjualan'                  WHERE stage = 5;
