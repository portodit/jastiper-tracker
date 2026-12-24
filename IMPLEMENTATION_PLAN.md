# Implementasi Jastiper Tracker System

## Overview
Implementasi sistem pendataan jastiper dengan fitur lengkap: target supply, timeline tracking, cost structure dengan monitoring pembayaran, unit HP management, buyer management, dan chatbot AI.

---

## Phase 1: Database Schema (lib/db)

### 1.1 New Tables

#### `jastiper_profiles` - Profile Jastiper
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| jastiper_code | text | JST-001, JST-002 (auto-generated) |
| name | text | Nama jastiper |
| whatsapp | text | Nomor WA |
| created_at | timestamp | |

#### `jastiper_batches` - Batch/Perjalanan Jastiper
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| profile_id | integer FK | Link ke jastiper_profiles |
| batch_name | text | e.g., "B5 - Chongqing" |
| departure_date | date | Tanggal berangkat (wajib) |
| return_date | date | Tanggal pulang (wajib) |
| total_days | integer | Auto-calculate (return - departure) |
| status | text | deal/berangkat/beli/kirim/selesai |
| notes | text | |
| created_at | timestamp | |

#### `units` - Unit HP yang Dibawa
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| batch_id | integer FK | Link ke jastiper_batches |
| model | text | iPhone 13 128GB |
| region | text | Dropdown (CN, HK, SG, etc) |
| imei | text | Optional |
| purchase_price | integer | Harga beli dalam IDR |
| created_at | timestamp | |

#### `servis` - Servis per Unit
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| unit_id | integer FK | Link ke units |
| type | text | housing/suntik_tagon/lcd |
| price | integer | Biaya servis |

#### `cost_items` - Semua Biaya
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| batch_id | integer FK | Link ke jastiper_batches |
| category | text | unit/servis/pajak/fee_jastip/ongkir_cina/ongkir_indo |
| item_name | text | Nama item |
| amount | integer | Nominal |
| is_paid | boolean | Lunas/belum |
| paid_date | date | Tanggal lunas |

#### `buyers` - Data Pembeli
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| name | text | Nama buyer |
| created_at | timestamp | |

#### `sales` - Penjualan
| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| unit_id | integer FK | Link ke units |
| buyer_id | integer FK | Link ke buyers |
| selling_price | integer | Harga jual |
| profit | integer | Auto-calculate (selling_price - unit_cost) |
| created_at | timestamp | |

### 1.2 Modify Existing Tables
- Hapus table `jastipers` (ganti dengan `jastiper_profiles` + `jastiper_batches`)

---

## Phase 2: Backend API (artifacts/api-server)

### 2.1 New Routes

#### `/api/jastiper-profiles`
- GET / - List semua jastiper profile
- POST / - Create profile (auto-generate JST code)
- GET /:id - Get profile + all batches
- PATCH /:id - Update profile
- DELETE /:id - Delete profile

#### `/api/batches`
- GET / - List batches (filter by profile_id, month)
- POST / - Create batch
- GET /:id - Get batch + units + costs
- PATCH /:id - Update batch
- DELETE /:id - Delete batch

#### `/api/units`
- GET /?batch_id=X - List units by batch
- POST / - Create unit
- PATCH /:id - Update unit
- DELETE /:id - Delete unit

#### `/api/servis`
- GET /?unit_id=X - List servis by unit
- POST / - Create servis
- PATCH /:id - Update servis
- DELETE /:id - Delete servis

#### `/api/costs`
- GET /?batch_id=X - List all costs for batch
- POST / - Create cost item
- PATCH /:id - Mark paid/unpaid
- DELETE /:id - Delete cost

#### `/api/buyers`
- GET / - List buyers
- POST / - Create buyer
- DELETE /:id - Delete buyer

#### `/api/sales`
- GET /?batch_id=X - List sales by batch
- POST / - Create sale (auto-calculate profit)
- DELETE /:id - Delete sale

#### `/api/stats/batch/:id`
- GET - Summary stats untuk batch (total cost, omzet, profit)

### 2.2 Update AI Parse
- Modify `/api/ai/parse` untuk output sesuai schema baru
- Extract: nama jastiper, unit HP (model, qty), tanggal berangkat/pulang

---

## Phase 3: Frontend (artifacts/jastiper-calendar)

### 3.1 New Pages

#### `/dashboard`
- Target bulanan/mingguan dengan progress bar
- Summary: total unit bulan ini, profit bulan ini
- Quick stats cards

#### `/jastipers`
- List semua profile jastiper
- Search by nama
- Button create profile baru

#### `/jastiper/:id`
- Profile info + batch list
- Add batch button

#### `/batch/:id`
- Timeline (departure, return, total days)
- Units table dengan servis
- Cost structure dengan status payment
- Sales table
- Summary (omzet, profit)

### 3.2 New Components

#### `ChatbotDialog`
- Input teks natural language
- AI parse → auto-populate form
- Toggle button di navbar

#### `BatchFormDialog`
- Form buat/edit batch
- Unit management (add/remove unit)
- Servis per unit
- Cost items

#### `CostItemRow`
- Tabel cost dengan toggle lunas/belum
- Edit amount inline

#### `SaleDialog`
- Pilih unit + buyer + harga jual
- Auto-calculate profit

#### `UnitCard`
- Model, region, IMEI
- Servis badges
- Status (sold/available)

### 3.3 Modify Existing

#### `/jastipers-list` → redirect ke `/jastipers`
#### `/jastiper/:id` → redirect ke `/batch/:id`

---

## Phase 4: Migration

### 4.1 Generate Drizzle Migration
```bash
cd lib/db
pnpm run push
```

### 4.2 Seed Data
- Create default buyers jika perlu

---

## Files to Create/Modify

### Database
- `lib/db/src/schema/jastiper-profiles.ts` (new)
- `lib/db/src/schema/jastiper-batches.ts` (new)
- `lib/db/src/schema/units.ts` (new)
- `lib/db/src/schema/servis.ts` (new)
- `lib/db/src/schema/cost-items.ts` (new)
- `lib/db/src/schema/buyers.ts` (new)
- `lib/db/src/schema/sales.ts` (new)
- `lib/db/src/schema/index.ts` (update - export new schemas)

### Backend
- `artifacts/api-server/src/routes/jastiper-profiles.ts` (new)
- `artifacts/api-server/src/routes/batches.ts` (new)
- `artifacts/api-server/src/routes/units.ts` (new)
- `artifacts/api-server/src/routes/servis.ts` (new)
- `artifacts/api-server/src/routes/costs.ts` (new)
- `artifacts/api-server/src/routes/buyers.ts` (new)
- `artifacts/api-server/src/routes/sales.ts` (new)
- `artifacts/api-server/src/routes/stats.ts` (new)
- `artifacts/api-server/src/routes/index.ts` (update - mount new routes)
- `artifacts/api-server/src/routes/ai.ts` (update - new output format)

### Frontend
- `artifacts/jastiper-calendar/src/pages/dashboard.tsx` (new)
- `artifacts/jastiper-calendar/src/pages/jastipers-page.tsx` (new)
- `artifacts/jastiper-calendar/src/pages/batch-detail.tsx` (new)
- `artifacts/jastiper-calendar/src/components/chatbot-dialog.tsx` (new)
- `artifacts/jastiper-calendar/src/components/batch-form-dialog.tsx` (new)
- `artifacts/jastiper-calendar/src/components/cost-tracker.tsx` (new)
- `artifacts/jastiper-calendar/src/components/sale-dialog.tsx` (new)
- `artifacts/jastiper-calendar/src/App.tsx` (update - add routes)
- `artifacts/jastiper-calendar/src/components/layout.tsx` (update - add chatbot button)

### API Client (if using codegen)
- `lib/api-client-react/src/generated.ts` (update - add new endpoints)
