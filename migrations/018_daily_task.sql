-- 018: modul Daily Task (template tahap, task harian, pengaturan video panduan)

CREATE TABLE IF NOT EXISTS daily_task_settings (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  youtube_url text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS daily_task_settings_user_idx
  ON daily_task_settings (user_id);

-- Template task: 5 tahap alur bisnis, tiap tahap punya beberapa sub task
CREATE TABLE IF NOT EXISTS daily_task_templates (
  id serial PRIMARY KEY,
  stage integer NOT NULL,
  stage_title text NOT NULL,
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS daily_task_templates_stage_idx
  ON daily_task_templates (stage);

-- Task harian yang dikerjakan user
CREATE TABLE IF NOT EXISTS daily_tasks (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_date date NOT NULL,
  template_id integer REFERENCES daily_task_templates(id) ON DELETE SET NULL,
  stage integer NOT NULL DEFAULT 1,
  stage_title text NOT NULL DEFAULT '',
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'todo',
  result_note text NOT NULL DEFAULT '',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daily_tasks_user_date_idx
  ON daily_tasks (user_id, task_date);

-- Seed 5 tahap + sub task + langkah detail
INSERT INTO daily_task_templates (stage, stage_title, title, detail, steps, sort_order)
VALUES
(1, 'Cari Jastiper', 'Posting & kumpulkan jastip', 'Posting jastip di Threads dan X dari 2 akun, kumpulkan link posting orang lain yang mau jastip.', '["Siapkan 2 tone caption: hard selling (tawarkan jastip regis iPhone) dan soft selling (cari jastiper, fee 2 juta dibayar langsung)", "Buat posting dari 2 akun berbeda, simpan link setiap posting", "Kumpulkan link posting target di Threads dan X", "Pastikan minimal 20 posting target terkumpul sebelum mulai komentar"]'::jsonb, 1),
(1, 'Cari Jastiper', 'DM prospek', 'Kirim DM ke calon jastiper (mahasiswa / orang muda, profil jelas, mau dikasih tahu tiketnya).', '["Saring kandidat: студen atau anak muda dengan profil jelas", "Kirim DM singkat: tujuan, negara, tanggal berangkat, fee, dan cara chat", "Tandai yang balas dan mau lanjut", "Catat nama, negara tujuan, dan tanggal berangkat di daftar jastiper"]'::jsonb, 2),
(1, 'Cari Jastiper', 'Catat prospek masuk daftar', 'Semua prospek yang deal awal harus masuk daftar jastiper dengan data lengkap.', '["Pastikan data: nama, kontak, negara, tanggal berangkat", "Simpan catatan kebutuhan unit (model, storage, warna)", "Tandai status awal: baru hubungi / sudah lanjut", "Selesai jika prospek sudah tercatat di daftar jastiper"]'::jsonb, 3),
(2, 'Verifikasi & Deal', 'Cek identitas & tiket', 'Cek KTP / KTM, tiket perjalanan, dan kontak keluarga jastiper.', '["Minta foto KTP atau KTM untuk verifikasi identitas", "Cek tiket: MASKAPAI, tanggal, dan kota asal", "Simpan nomor kontak keluarga sebagai cadangan", "Catat catatan risiko: kondisi unit, garansi, dan status regis"]'::jsonb, 4),
(2, 'Verifikasi & Deal', 'Sepakati fee, DP, dan risiko', 'Tentukan fee jastip, DP, dan timeline pembaruan posisi.', '["Tetapkan nominal fee dan cara pembayarannya", "Tentukan DP yang dibayar di awal sebagai pengikat", "Sepakati aturan risiko: unit rusak, telat, atau batal", "Tentukan jadwal update posisi"]'::jsonb, 5),
(2, 'Verifikasi & Deal', 'Kesepakatan tertulis', 'Buat kesepakatan tertulis dan simpan bukti chat.', '["Ringkas kesepakatan: unit, fee, DP, timeline, risiko", "Kirim ke jastiper untuk konfirmasi", "Simpan screenshot chat sebagai bukti", "Selesai jika kesepakatan tertulis ada"]'::jsonb, 6),
(3, 'Order & Pantau', 'Tentukan unit & transfer', 'Pilih unit yang mau dibeli, transfer dana, simpan bukti.', '["Tentukan unit: model, storage, warna, dan harga beli", "Hitung total: harga unit + fee + ongkos kirim", "Transfer dana ke jastiper", "Simpan bukti transfer di folder bukti beli"]'::jsonb, 7),
(3, 'Order & Pantau', 'Pantau posisi jastiper', 'Update posisi harian sampai jastiper mendarat.', '["Minta update posisi harian dari jastiper", "Catat status: masihshopping, sudah beli, sudah kirim, atau sudah tiba", "Perbarui tanggal estimasi tiba di daftar jastiper", "Selesai jika jastiper sudah mendarat di Indonesia"]'::jsonb, 8),
(4, 'Terima & QC', 'QC fisik unit', 'Cek kondisi fisik, IMEI, baterai, dan status registrasi.', '["Cek fisik: layar, bodi, kamera, tombol", "Cek IMEI dan cocokkan dengan unit saat order", "Cek baterai: health cycle dan kapasitas", "Cek status registrasi dan Sisa aktivasi"]'::jsonb, 9),
(4, 'Terima & QC', 'Pelunasan fee', 'Lunasi fee jastiper setelah unit diterima dan lolos QC.', '["Konfirmasi QC ke jastiper", "Lunasi fee sesuai kesepakatan", "Simpan bukti pelunasan", "Tandai transaksi selesai di daftar jastiper"]'::jsonb, 10),
(4, 'Terima & QC', 'Masukkan ke stok', 'Unit yang lolos QC masuk ke stok siap jual.', '["Catat IMEI dan kondisi unit", "Tentukan harga jual(unit B2B dan B2C)", "Masukkan unit ke stok dengan store tujuan", "Selesai jika unit sudah masuk stok"]'::jsonb, 11),
(5, 'Jual', 'Tawarkan ke B2B', 'Tawarkan unit ke pelanggan B2B (reseller, toko, perusahaan).', '["Siapkan daftar unit siap jual beserta harga B2B", "Kirim penawaran ke pelanggan B2B lama dan baru", "Follow up yang minta sample atau cek unit", "Catat jumlah unit yang dipesan"]'::jsonb, 12),
(5, 'Jual', 'Tawarkan ke B2C', 'Tawarkan unit ke pembeli individu.', '["Buat Caption penjualan singkat untuk B2C", "Posting ke kanal sosial dan marketplace", "Jawab pertanyaan pembeli: garansi, warna, ongkir", "Catat pembeli yang sudah DP"]'::jsonb, 13),
(5, 'Jual', 'Invoice & kirim unit', 'Terbitkan invoice, kirim unit, dan konfirmasi diterima.', '["Terbitkan invoice beserta rincian biaya alokasi per unit", "Kemas unit dan konfirmasi ongkir ke pembeli", "Kirim unit dan minta konfirmasi diterima", "Catat nomor invoice di penjualan"]'::jsonb, 14),
(5, 'Jual', 'Pelunasan & rekap', 'Tastikan pembayaran lunas dan rekap penjualan harian.', '["Cek semua invoice hari ini sudah lunas", "Tagih yang masih outstanding", "Catat omzet, jumlah unit, dan margin hari ini di rekap", "Selesai jika pembayaran lunas"]'::jsonb, 15);
