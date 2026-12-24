-- 020: alur Tahap 1 "Pencarian Jastiper" versi LMS — kumpulkan 20 link posting (CTA marker) → buat posting soft & hard → hubungi & catat prospek

UPDATE daily_task_templates SET
  title = 'Kumpulkan link posting jastip (minimal 20)',
  detail = 'Cari posting jastip yang masih OPEN di Threads dan X untuk negara China, Malaysia, dan Jepang. Kumpulkan minimal 20 link posting. Setelah 20 link terkumpul, tandai satu per satu mana yang sudah dikomen (CTA) dan mana yang belum — pakai format komentar yang sudah disiapkan.',
  steps = '["Cari posting jastip open di Threads dan X: China, Malaysia, dan Jepang", "Catat link + author + negara tujuan; kumpulkan minimal 20 link posting", "Kirim komentar dengan format soft/hard ke posting yang belum dikomen", "Tandai posting yang sudah dikomen supaya tidak dikomentari dua kali"]'::jsonb
WHERE stage = 1 AND title = 'Posting & kumpulkan jastip';

UPDATE daily_task_templates SET
  title = 'Buat posting jastip IMEI (soft & hard)',
  detail = 'Buat 2 posting dari 2 akun berbeda: 1 hard selling (tawarkan jastip regis iPhone + IMEI, fee 2 juta dibayar di awal) dan 1 soft selling (cari jastiper kirim HP ke Indonesia, tanpa menyebut IMEI).',
  steps = '["Siapkan 2 tone caption: hard selling (regis iPhone + IMEI) dan soft selling (cari jastiper)", "Buat posting dari 2 akun berbeda, simpan link setiap posting", "Pastikan nomor WA ada di caption dan ajakan balas lewat WA", "Catat link posting di daftar posting sendiri"]'::jsonb
WHERE stage = 1 AND title = 'Hubungi calon jastiper';

UPDATE daily_task_templates SET
  title = 'Hubungi calon & catat prospek',
  detail = 'Hubungi calon jastiper yang balas (DM singkat), lalu catat semua prospek yang deal awal ke daftar jastiper dengan data lengkap.',
  steps = '["Saring kandidat: studen atau anak muda dengan profil jelas", "Kirim DM singkat: tujuan, negara, tanggal berangkat, fee, dan cara chat", "Tandai yang balas dan mau lanjut", "Catat nama, negara tujuan, dan tanggal berangkat di daftar jastiper"]'::jsonb
WHERE stage = 1 AND title = 'Catat prospek masuk daftar';

-- Samakan dengan task harian yang sudah ada (2026-12-18 dsb)
UPDATE daily_tasks SET
  title = 'Kumpulkan link posting jastip (minimal 20)',
  detail = 'Cari posting jastip yang masih OPEN di Threads dan X untuk negara China, Malaysia, dan Jepang. Kumpulkan minimal 20 link posting. Setelah 20 link terkumpul, tandai satu per satu mana yang sudah dikomen (CTA) dan mana yang belum — pakai format komentar yang sudah disiapkan.',
  steps = '["Cari posting jastip open di Threads dan X: China, Malaysia, dan Jepang", "Catat link + author + negara tujuan; kumpulkan minimal 20 link posting", "Kirim komentar dengan format soft/hard ke posting yang belum dikomen", "Tandai posting yang sudah dikomen supaya tidak dikomentari dua kali"]'::jsonb
WHERE stage = 1 AND title = 'Posting & kumpulkan jastip';

UPDATE daily_tasks SET
  title = 'Buat posting jastip IMEI (soft & hard)',
  detail = 'Buat 2 posting dari 2 akun berbeda: 1 hard selling (tawarkan jastip regis iPhone + IMEI, fee 2 juta dibayar di awal) dan 1 soft selling (cari jastiper kirim HP ke Indonesia, tanpa menyebut IMEI).',
  steps = '["Siapkan 2 tone caption: hard selling (regis iPhone + IMEI) dan soft selling (cari jastiper)", "Buat posting dari 2 akun berbeda, simpan link setiap posting", "Pastikan nomor WA ada di caption dan ajakan balas lewat WA", "Catat link posting di daftar posting sendiri"]'::jsonb
WHERE stage = 1 AND title = 'Hubungi calon jastiper';

UPDATE daily_tasks SET
  title = 'Hubungi calon & catat prospek',
  detail = 'Hubungi calon jastiper yang balas (DM singkat), lalu catat semua prospek yang deal awal ke daftar jastiper dengan data lengkap.',
  steps = '["Saring kandidat: studen atau anak muda dengan profil jelas", "Kirim DM singkat: tujuan, negara, tanggal berangkat, fee, dan cara chat", "Tandai yang balas dan mau lanjut", "Catat nama, negara tujuan, dan tanggal berangkat di daftar jastiper"]'::jsonb
WHERE stage = 1 AND title = 'Catat prospek masuk daftar';
