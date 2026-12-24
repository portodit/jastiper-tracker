# Bug Fix: Biaya Lainnya Nominal Double di UI

## Masalah

Saat membuat biaya lainnya (Fee Jastip, Pajak, Ongkir Indo, Dus HP) melalui form **Tambah Biaya Lainnya**, nominal yang tampil di tabel UI menjadi **2x lipat** dari nilai seharusnya. Kolom **Terbayar** terlihat "lebih kecil" dari **Nominal**, sehingga status显示 **DP** padahal seharusnya **Lunas** (karena semua biaya sudah lunas).

### Contoh

| Item         | Nominal (Seharusnya) | Nominal (UI显示) | Terbayar | Sisa  | Status (UI) | Status (Seharusnya) |
|---|---|---|---|---|---|---|
| Fee Jastip   | Rp 1,318,000         | Rp 2,636,000     | Rp 1,318,000 | Rp 1,318,000 | DP     | Lunas |
| Pajak & Bea | Rp 433,000           | Rp 866,000       | Rp 433,000   | Rp 433,000   | DP     | Lunas |
| Ongkir Indo  | Rp 120,000           | Rp 240,000       | Rp 120,000   | Rp 120,000   | DP     | Lunas |
| Dus HP       | Rp 70,000            | Rp 140,000       | Rp 70,000    | Rp 70,000    | DP     | Lunas |

---

## Root Cause

### 1. `quantity` Disimpan Salah di Database

Setiap biaya lainnya (kecuali `ongkir_cina`) disimpan dengan `quantity = 2` di database. Tapi `amount` sudah berisi **nominal total**, bukan per-unit.

**Logika penyimpanan lama:**
```
amount = nominal_total
quantity = jumlah_unit  ← SALAH untuk non-ongkir_cina
```

**Logika rendering UI:**
```
nominal_display = amount × quantity  ← double!
```

Ini menyebabkan setiap biaya non-ongkir_cina selalu显示 2x lipatnya.

### 2. Batch Reference (Batch 1 vs Batch 5)

- **Batch 1** (benar): semua biaya lain `qty=1`, `amount` = nominal total
- **Batch 5** (salah): semua biaya lain `qty=2`, `amount` = nominal total → 显示 2x

### 3. `handleSaveLainnya` Menyimpan `quantity` dari Form

Fungsi `handleSaveLainnya` menyimpan `quantity: qty` dari form, di mana `qty` adalah jumlah unit yang dipilih (misal 2 unit). Ini menyebabkan semua biaya non-ongkir_cina tersimpan dengan `qty=2`.

### 4. `paidAmount` juga Double

Di kondisi tertentu, `paidAmount` dihitung sebagai `effectiveNominal * qty * rate`, yang menggandakan nilaipaid untuk kategori non-ongkir_cina.

---

## Aturan Penyimpanan Biaya

Hanya **2 kategori** yang benar-benar menggunakan `amount × quantity`:
- `unit` — harga per unit × jumlah unit
- `ongkir_cina` — ongkir dari Cina per unit × jumlah unit (dalam RMB)

Semua kategori lain (`fee_jastip`, `pajak`, `ongkir_indo`, `dus`, `servis`):
- `amount` = **nominal total** (sudah termasuk semua unit)
- `quantity` = **1** (untuk keperluan sistem, bukan perkalian)
- `unit_ids` = array ID unit yang terkait (untuk tracking/link saja)

---

## Perbaikan

### Fix 1: Update Database — Set `quantity = 1` untuk Semua Biaya Non-ongkir_cina

```sql
UPDATE cost_items
SET quantity = 1
WHERE batch_id = [batch_id]
  AND category NOT IN ('unit', 'ongkir_cina');
```

### Fix 2: Form `handleSaveLainnya` — quantity Berdasarkan Kategori

**File:** `artifacts/jastiper-calendar/src/components/cost-tab.tsx`

```tsx
// SEBELUM (salah):
quantity: qty,

// SESUDAH (benar):
quantity: selectedCategory === "ongkir_cina" ? qty : 1,
```

### Fix 3: paidAmount — Hanya `ongkir_cina` yang Kalikan dengan qty

```tsx
// SEBELUM (salah):
const paidAmount = isPaid ? effectiveNominal * qty * rate : terbayar * rate;

// SESUDAH (benar):
const paidAmount = isPaid
  ? amount * (selectedCategory === "ongkir_cina" ? qty : 1)
  : terbayar * rate;
```

### Fix 4: Validation `terbayar > effectiveNominal` — Tanpa qty

```tsx
// SEBELUM:
if (!skipValidationCategories.includes(selectedCategory) && terbayar > effectiveNominal * qty)

// SESUDAH:
if (!skipValidationCategories.includes(selectedCategory) && terbayar > effectiveNominal)
```

---

## Ringkasan Fix di Kode

### Rendering Tabel Biaya Lainnya
**File:** `cost-tab.tsx`, baris ~1066

```tsx
// amount × quantity only for ongkir_cina (RMB price × qty); others already have total amount
const total = item.category === "ongkir_cina"
  ? Number(item.amount) * Number(item.quantity)
  : Number(item.amount);
```

### Total Footer Tabel Biaya Lainnya
**File:** `cost-tab.tsx`, baris ~1146

```tsx
// Total Nominal
costs.filter(c => c.category !== "unit").reduce((s, c) =>
  s + (c.category === "ongkir_cina"
    ? Number(c.amount) * Number(c.quantity)
    : Number(c.amount)
  ), 0)

// Total Sisa
costs.filter(c => c.category !== "unit").reduce((s, c) =>
  s + ((c.category === "ongkir_cina"
    ? Number(c.amount) * Number(c.quantity)
    : Number(c.amount)) - Number(c.paidAmount ?? 0)
  ), 0)
```

### Backend Summary API
**File:** `api-server/src/routes/batches.ts`, baris ~225-229

```typescript
const totalOngkirIndo = ongkirIndoItems.reduce((s, c) => s + Number(c.amount), 0);
const totalFeeJastip = feeJastipItems.reduce((s, c) => s + Number(c.amount), 0);
const totalPajak = pajakItems.reduce((s, c) => s + Number(c.amount), 0);
const totalServis = servisItems.reduce((s, c) => s + Number(c.amount), 0);
const totalDus = dusItems.reduce((s, c) => s + Number(c.amount), 0);
// ongkir_cina only:
const totalOngkirCina = ongkirCinaItems.reduce((s, c) => s + Number(c.amount) * Number(c.quantity), 0);
```

---

## Checklist Pencegahan

- [x] Fix rendering tabel biaya lainnya — conditional `ongkir_cina` only
- [x] Fix total footer biaya lainnya — conditional `ongkir_cina` only
- [x] Fix backend summary API — conditional `ongkir_cina` only
- [x] Fix `handleSaveLainnya` — `quantity: 1` untuk non-ongkir_cina
- [x] Fix `handleSaveLainnya` — `paidAmount` conditional `ongkir_cina`
- [x] Fix validation `terbayar` — tanpa `* qty`
- [x] Fix database existing data — set `qty=1` untuk batch 5
- [ ] Pertimbangkan validasi di API/DB level — reject `quantity > 1` untuk kategori non-ongkir_cina

---

## Catatan Tambahan

### Kenapa `ongkir_cina`特殊?

`ongkir_cina` disimpan dalam **RMB** dengan `amount` = ongkir **per-unit** (dalam RMB), `quantity` = jumlah unit. Ini karena ongkir dari Cina dihitung per barang yang dikirim. Maka `amount × quantity` valid untuk kategori ini.

### Field `unit_ids` vs `quantity`

- `unit_ids` → untuk **link/mapping** unit mana yang terkait biaya ini (array JSONB)
- `quantity` → untuk **perkalian** hanya pada ongkir_cina; untuk semua kategori lain = 1

Contoh pajak Rp 433,000 untuk 2 unit:
```
amount = 433000  ← nominal total
quantity = 1     ← bukan 2
unit_ids = [48, 49]  ← 2 unit terkait
```

Contoh ongkir_cina Rp 200 RMB × 2 unit:
```
amount = 200  ← per unit dalam RMB
quantity = 2  ← 2 unit
unit_ids = [48, 49]
```
