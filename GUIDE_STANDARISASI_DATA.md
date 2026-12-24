# 📜 Panduan Standarisasi Penulisan Data Batch Jastiper
Versi: 1.0 (Juni 2026)

Dokumen ini disusun untuk memastikan seluruh data yang dimasukkan ke dalam sistem **Jastiper Tracker** konsisten, rapi, dan mudah dibaca oleh admin serta sistem rekapitulasi otomatis.

---

## 📱 1. Penulisan Nama Unit iPhone (Modal Unit)
Kategori **Modal Unit (Stok)** adalah data yang paling krusial karena akan otomatis diringkas (rekap) di halaman utama.

### ✅ Format Standar:
`iPhone [Seri] [Varian] [Storage] [Warna]`

*Contoh yang Benar:*
- `iPhone 13 Basic 128Gb Starlight`
- `iPhone 13 Pro 256Gb Sierra Blue`
- `iPhone 14 Pro Max 512Gb Space Black`

Penulisan storage memakai **`Gb` / `Tb`** (huruf besar untuk G/T, huruf kecil untuk b) — konsisten dengan master data unit.

### ❌ Jangan Lakukan:
- **Jangan mengetik nama unit manual:** Pilih dari dropdown *Item / Spesifikasi* yang datanya berasal dari Master Data Unit. Unit yang tidak ada di dropdown berarti master datanya belum di-update — hubungi Admin.
- **Jangan menulis warna di kotak Spesifikasi secara terpisah:** Warna sudah menyatu di dalam nama unit dari dropdown.
- **Jangan menulis "GB" / "gb" / "128" tanpa satuan:** Selalu ikut satuan `Gb`/`Tb` sesuai dropdown.
- **Jangan menulis harga mata uang asing di nama barang:** Masukkan harga beli dalam Rupiah di kolom Harga Satuan.
- **Jangan menulis teks tambahan (Notes):** Jika ada catatan tambahan, gunakan kolom *Notes* (jika ada) atau pisahkan sebagai item baru.

---

## 🎨 2. Pemilihan Warna & IMEI
Pastikan data teknis terpisah dari nama model agar sistem bisa melakukan filter dengan akurat.

1.  **Warna:** Nama unit sudah memuat warna (dipilih lewat dropdown **Item / Spesifikasi**). Jika warna yang dibutuhkan tidak ada di dropdown, hubungi Admin untuk update Master Data.
2.  **IMEI:** Masukkan nomor IMEI/Serial Number di kotak yang tersedia. Jika belum ada saat beli, isi tanda hubung `-` terlebih dahulu dan segera update setelah barang di tangan.

---

## 💰 3. Penulisan Kategori Biaya Lain
Selain unit iPhone, pastikan kategori biaya lainnya dipilih dengan tepat:

- **Fee Jastip:** Gunakan kategori `Fee Jastip`. Nama item: `Fee Jastip [Nama Jastiper]`.
- **Ongkir:** Gunakan kategori `Shipping` atau `Logistik`.
- **Pajak:** Gunakan kategori `Tax` atau `Pajak`.

---

## 💡 4. Mengapa Harus Ikut Standar Ini?
1.  **Rekap Otomatis:** Sistem menjumlahkan unit berdasarkan nama yang identik. Karena nama unit diambil dari dropdown Master Data, format seragam sudah pasti. Data lama yang masih memakai `128gb` tetap terbaca sebagai unit yang sama karena pencocokan internal menormalisasi huruf besar/kecil.
2.  **Audit Cepat:** Memudahkan Admin memantau stok yang akan masuk berdasarkan Model & Warna secara real-time.
3.  **Halaman Edit Pintar:** Form edit akan langsung terisi otomatis jika penamaan Anda benar. Jika penamaan berantakan, form akan kembali kosong/default.

---
**Harap dipatuhi oleh seluruh Jastiper.**
*Admin Jastiper Tracker*
