# Panduan Membuat Batch Baru

## Format Data yang Benar

UI Jastiper Tracker menggunakan **2 field** untuk menyimpan data metode pengadaan:

| Field | Gunanya | Contoh untuk AMINAH + AIHUISHOU + DASHATOU |
|---|---|---|
| `notes` | Untuk mendeteksi **tombol** mana yang aktif | `"Metode: Online Store, Offline Store\nKuota: 4 Unit"` |
| `procurement_method` | Untuk menyimpan **nama store** | `"AIHUISHOU (Online) & DASHATOU (Offline)"` |

---

## Parsing di Frontend

UI membaca data dari 2 sumber:

### 1. Tombol Metode Pengadaan (dari `notes`)
```
notes.includes("Online Store")  → aktifin tombol "Online Store"
notes.includes("Offline Store")  → aktifin tombol "Offline Store"
notes.includes("Kirim HP")      → aktifin tombol "Kirim HP"
```

### 2. Nama Store (dari `procurement_method` / `store_name`)
```
procurement_method = "AIHUISHOU (Online) & DASHATOU (Offline)"
Regex "([A-Za-z0-9]+)\s*\(Offline\)"  → extract "DASHATOU"
Regex "([A-Za-z0-9]+)\s*\(Online\)"   → extract "AIHUISHOU"
```

---

## Format Payload Saat Create / Update Batch

### `notes`
```
Metode: Online Store, Offline Store
Kuota: 4 Unit
```

Atau sesuai metode yang dipilih:
- **Hanya Online**: `"Metode: Online Store\nKuota: 4 Unit"`
- **Hanya Offline**: `"Metode: Offline Store\nKuota: 4 Unit"`
- **Keduanya**: `"Metode: Online Store, Offline Store\nKuota: 4 Unit"`
- **Kirim HP**: `"Metode: Kirim HP oleh [NAMA-KURIR]\nKuota: 4 Unit"`

### `procurement_method`
```
Hanya Online Store AIHUISHOU:
  "AIHUISHOU (Online)"

Hanya Offline Store DASHATOU:
  "DASHATOU (Offline)"

Keduanya:
  "AIHUISHOU (Online) & DASHATOU (Offline)"

Kirim HP:
  "kirim hp"
```

### `store_name` (opsional)
Sama dengan `procurement_method`.

---

## Kesalahan Umum yang Harus Dihindari

### ❌ SALAH: `procurement_method` tidak ada "(Online)" / "(Offline)"
```
procurement_method = "Online Store & Offline Store"
```
→ Store name tidak akan ter-isi karena regex tidak cocok.

### ❌ SALAH: `notes` tidak ada "Online Store" / "Offline Store"
```
notes = "Kuota: 4 Unit"
```
→ Tombol metode pengadaan tidak akan aktif.

### ❌ SALAH: `procurement_method` = nama store tanpa tanda kurung
```
procurement_method = "AIHUISHOU dan DASHATOU"
```
→ Tidak cocok regex, store name tidak keisi.

---

## Ringkasan

| Kamu mau... | `notes` harus isi | `procurement_method` harus isi |
|---|---|---|
| Online Store Aihuisuo | `"Metode: Online Store"` | `"AIHUISUO (Online)"` |
| Offline Store Dashatou | `"Metode: Offline Store"` | `"DASHATOU (Offline)"` |
| Keduanya | `"Metode: Online Store, Offline Store"` | `"AIHUISUO (Online) & DASHATOU (Offline)"` |
| Kirim HP | `"Metode: Kirim HP oleh NAMA"` | `"kirim hp"` |

> **Pastikan TIDAK ada kata "Online Store" / "Offline Store" di `procurement_method` — cukup pakai nama store + `(Online)` / `(Offline)`.**

---

## Seeder Kota/Distrik

Field **Negara → Kota/Distrik** di form Tambah Batch (Jastiper Lama & Jastiper Baru) memakai dropdown dari tabel `master_cities`.

Sumber data: `migrations/010_seed_master_cities.sql` (322 kota/distrik, 9 negara).

Jalankan seeder (aman dijalankan berulang, idempoten):

```bash
pnpm --filter @workspace/scripts seed-cities
```

Script ini membuat tabelnya bila belum ada, menerapkan SQL seeder, lalu mencetak jumlah kota per negara dan negara mana yang belum punya data.

Di VPS, arahkan `DATABASE_URL` ke database aplikasi dulu sebelum menjalankan perintah di atas.

---

## Seeder Master Data Unit

Dropdown **Item / Spesifikasi** di dialog *Tambah Unit* (Detail Batch) diisi dari tabel `iphone_color_variants`.

Format nama unit: `iPhone [Seri] [Varian] [Storage] [Warna]` — contoh: `iPhone 13 Basic 128Gb Starlight`.

Storage ditulis `Gb`/`Tb` (huruf G/T besar, huruf b kecil) supaya seragam dengan placeholder di form Tambah Unit. Nama unit **diisi lewat dropdown** yang mengambil data dari master data, bukan diketik manual.

Jalankan seeder (aman dijalankan berulang, idempoten):

```bash
pnpm --filter @workspace/scripts seed-units
```

Isi seeder (`scripts/src/seed-units.ts`):

| Seri | Varian | Storage | Warna per model |
|---|---|---|---|
| iPhone 8 | Basic, Plus | 64Gb–256Gb | warna resmi tiap model |
| iPhone X | Basic | 64Gb–256Gb | warna resmi tiap model |
| iPhone XS | Basic, Max | 64Gb–512Gb | warna resmi tiap model |
| iPhone XR | Basic | 64Gb–256Gb | warna resmi tiap model |
| iPhone SE | 2nd Gen, 3rd Gen | 64Gb–256Gb | warna resmi tiap model |
| iPhone 11 | Basic, Pro, Pro Max | 64Gb–512Gb | warna resmi tiap model |
| iPhone 12 | Basic, Mini, Pro, Pro Max | 64Gb–512Gb | warna resmi tiap model |
| iPhone 13 | Basic, Mini, Pro, Pro Max | 64Gb–1Tb | warna resmi tiap model |
| iPhone 14 | Basic, Plus, Pro, Pro Max | 128Gb–1Tb | warna resmi tiap model |
| iPhone 15 | Basic, Plus, Pro, Pro Max | 128Gb–1Tb | warna resmi tiap model |
| iPhone 16 | Basic, Plus, Pro, Pro Max | 128Gb–1Tb | warna resmi tiap model |
| iPhone 16e | Basic | 128Gb–512Gb | warna resmi tiap model |
| iPhone 17 | Basic, Air, Pro, Pro Max | 256Gb–2Tb | warna resmi tiap model |
| iPhone 17e | Basic | 256Gb–512Gb | warna resmi tiap model |
| iPhone 18 | Pro, Pro Max | 256Gb–2Tb | warna resmi tiap model |
| iPhone Duo | Basic | 256Gb–2Tb | warna resmi tiap model |

Total master data saat ini: 130 model, 577 varian warna, 40 warna.

Script ini juga menulis ulang array `colors` pada `iphone_models` (dulu semua model memakai daftar warna generik yang sama) dan mengisi `cost_items.iphone_id` untuk unit lama yang namanya cocok. Pencocokan nama lama (`128gb`/`1tb`) dinormalisasi, jadi data lama tetap terhubung ke varian yang benar.
